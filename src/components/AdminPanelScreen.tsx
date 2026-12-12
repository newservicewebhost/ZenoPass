import React, { useEffect, useMemo, useState } from 'react';
import {
  Banknote,
  Bell,
  Bitcoin,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Copy,
  CreditCard,
  Database,
  Download,
  Gift,
  Globe,
  LayoutDashboard,
  Plus,
  ScrollText,
  Search,
  Send,
  Server,
  Shield,
  ShieldCheck,
  Sliders,
  Tag,
  Trash2,
  Users,
  Wallet,
  XCircle,
} from 'lucide-react';
import { BOOTSTRAP_ADMIN_EMAIL } from '../data/mockVpnData';
import {
  AccountPlan,
  AdminAuditLogRecord,
  AdminRoleRecord,
  AffiliateConfig,
  AffiliatePartnerRecord,
  AffiliatePayoutRecord,
  AffiliateStatus,
  IssueReportRecord,
  IssueSeverity,
  IssueStatus,
  NotificationKind,
  PaymentConfig,
  PaymentRequestRecord,
  PromoCouponRecord,
  ReferralRecord,
  ServerContinent,
  UserProfileRecord,
  VpnServer,
} from '../types/vpn';
import { normalizeCouponCode } from '../services/vpnDataService';
import { ActionMenu } from './ActionMenu';

function csvEscapeCell(raw: unknown): string {
  const str = String(raw ?? '').replace(/\r?\n/g, ' ');
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

function downloadCsvFile(filename: string, headers: string[], rows: unknown[][]) {
  const lines = [
    headers.map(csvEscapeCell).join(','),
    ...rows.map((r) => r.map(csvEscapeCell).join(',')),
  ];
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

interface AdminPanelScreenProps {
  currentUserUid: string;
  servers: VpnServer[];
  reports: IssueReportRecord[];
  users: UserProfileRecord[];
  adminRoles: AdminRoleRecord[];
  paymentConfig: PaymentConfig;
  paymentRequests: PaymentRequestRecord[];
  affiliateConfig: AffiliateConfig;
  affiliatePartners: AffiliatePartnerRecord[];
  referrals: ReferralRecord[];
  affiliatePayouts: AffiliatePayoutRecord[];
  promoCoupons: PromoCouponRecord[];
  auditLogs: AdminAuditLogRecord[];
  onSeedServers: (forceMerge?: boolean) => Promise<void>;
  onUpsertServer: (server: VpnServer) => Promise<void>;
  onDeleteServer: (serverId: string) => Promise<void>;
  onUpdateReport: (
    reportId: string,
    updates: { status: IssueStatus; severity: IssueSeverity; adminResponse: string }
  ) => Promise<void>;
  onDeleteReport: (reportId: string) => Promise<void>;
  onUpdateUser: (
    uid: string,
    updates: { plan: AccountPlan; accountStatus: 'active' | 'suspended' }
  ) => Promise<void>;
  onGrantAdmin: (uid: string, email: string) => Promise<void>;
  onRevokeAdmin: (uid: string) => Promise<void>;
  onSavePaymentConfig: (config: PaymentConfig) => Promise<void>;
  onResolvePaymentRequest: (
    request: PaymentRequestRecord,
    decision: 'approved' | 'rejected',
    adminNote: string
  ) => Promise<void>;
  onSaveAffiliateConfig: (config: AffiliateConfig) => Promise<void>;
  onResolveAffiliatePartner: (
    uid: string,
    decision: Extract<AffiliateStatus, 'approved' | 'rejected'>,
    adminNote: string
  ) => Promise<void>;
  onResolveReferral: (
    referralId: string,
    decision: Extract<AffiliateStatus, 'approved' | 'rejected'>,
    adminNote: string
  ) => Promise<void>;
  onResolveAffiliatePayout: (
    payoutId: string,
    decision: Extract<AffiliateStatus, 'approved' | 'rejected'>,
    adminNote: string
  ) => Promise<void>;
  onUpsertCoupon: (params: {
    code: string;
    discountPercent: number;
    active: boolean;
    maxUses: number;
    note: string;
    isNew?: boolean;
    existingUsedCount?: number;
  }) => Promise<void>;
  onDeleteCoupon: (code: string) => Promise<void>;
  onSendUserNotification: (params: {
    userId: string;
    title: string;
    message: string;
    kind: NotificationKind;
  }) => Promise<void>;
}

type AdminSubTab =
  | 'overview'
  | 'payments'
  | 'coupons'
  | 'affiliate'
  | 'servers'
  | 'tickets'
  | 'users'
  | 'audit';

const CONTINENTS: ServerContinent[] = [
  'Americas',
  'Europe',
  'Middle East & Africa',
  'Asia-Pacific',
];

export const AdminPanelScreen: React.FC<AdminPanelScreenProps> = ({
  currentUserUid,
  servers,
  reports,
  users,
  adminRoles,
  paymentConfig,
  paymentRequests,
  affiliateConfig,
  affiliatePartners,
  referrals,
  affiliatePayouts,
  promoCoupons,
  auditLogs,
  onSeedServers,
  onUpsertServer,
  onDeleteServer,
  onUpdateReport,
  onDeleteReport,
  onUpdateUser,
  onGrantAdmin,
  onRevokeAdmin,
  onSavePaymentConfig,
  onResolvePaymentRequest,
  onSaveAffiliateConfig,
  onResolveAffiliatePartner,
  onResolveReferral,
  onResolveAffiliatePayout,
  onUpsertCoupon,
  onDeleteCoupon,
  onSendUserNotification,
}) => {
  const [subTab, setSubTab] = useState<AdminSubTab>('overview');
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Payment & Platform Config Form State
  const [configDraft, setConfigDraft] = useState<PaymentConfig>(paymentConfig);
  useEffect(() => {
    setConfigDraft(paymentConfig);
  }, [paymentConfig]);
  const [paySearch, setPaySearch] = useState('');
  const [payStatusFilter, setPayStatusFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all');
  const [payAdminNotes, setPayAdminNotes] = useState<Record<string, string>>({});

  // Promo Coupons Form State
  const [couponCodeDraft, setCouponCodeDraft] = useState('');
  const [couponDiscountDraft, setCouponDiscountDraft] = useState(25);
  const [couponMaxUsesDraft, setCouponMaxUsesDraft] = useState(100);
  const [couponNoteDraft, setCouponNoteDraft] = useState('');

  // Broadcast Notification Form State
  const [broadcastTarget, setBroadcastTarget] = useState<'all' | string>('all');
  const [broadcastKind, setBroadcastKind] = useState<NotificationKind>('system');
  const [broadcastTitle, setBroadcastTitle] = useState('');
  const [broadcastMessage, setBroadcastMessage] = useState('');

  // Affiliate & Refer Config + Moderation State
  const [affDraft, setAffDraft] = useState<AffiliateConfig>(affiliateConfig);
  useEffect(() => {
    setAffDraft(affiliateConfig);
  }, [affiliateConfig]);
  const [affAdminNotes, setAffAdminNotes] = useState<Record<string, string>>({});
  const [affQueueFilter, setAffQueueFilter] = useState<'all' | AffiliateStatus>('all');

  // Ticket filters & drafts
  const [ticketFilter, setTicketFilter] = useState<'all' | IssueStatus>('all');
  const [ticketSeverityFilter, setTicketSeverityFilter] = useState<'all' | IssueSeverity>('all');
  const [ticketSearch, setTicketSearch] = useState('');
  const [expandedDiagIds, setExpandedDiagIds] = useState<Record<string, boolean>>({});
  const [draftResponses, setDraftResponses] = useState<Record<string, string>>({});
  const [draftStatuses, setDraftStatuses] = useState<Record<string, IssueStatus>>({});

  // Server filters & add-node collapsible state
  const [addNodeOpen, setAddNodeOpen] = useState(false);
  const [serverSearch, setServerSearch] = useState('');
  const [serverContinentFilter, setServerContinentFilter] = useState<'all' | ServerContinent>('all');
  const [serverTierFilter, setServerTierFilter] = useState<'all' | 'free' | 'pro'>('all');
  const [serverStatusFilter, setServerStatusFilter] = useState<'all' | 'online' | 'maintenance'>('all');
  const [newCountry, setNewCountry] = useState('');
  const [newCity, setNewCity] = useState('');
  const [newRegionCode, setNewRegionCode] = useState('');
  const [newContinent, setNewContinent] = useState<ServerContinent>('Europe');
  const [newFlag, setNewFlag] = useState('🌐');
  const [newIp, setNewIp] = useState('');
  const [newTier, setNewTier] = useState<'free' | 'pro'>('free');

  // User search & filters
  const [userSearch, setUserSearch] = useState('');
  const [userPlanFilter, setUserPlanFilter] = useState<'all' | AccountPlan>('all');
  const [userStatusFilter, setUserStatusFilter] = useState<'all' | 'active' | 'suspended'>('all');

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2800);
  };

  const openTicketsCount = reports.filter((r) => r.status !== 'resolved').length;
  const pendingPaymentsCount = paymentRequests.filter((r) => r.status === 'pending').length;
  const pendingAffPartnersCount = affiliatePartners.filter((p) => p.status === 'pending').length;
  const pendingReferralsCount = referrals.filter((r) => r.status === 'pending').length;
  const pendingPayoutsCount = affiliatePayouts.filter((p) => p.status === 'pending').length;
  const totalAffiliatePendingCount =
    pendingAffPartnersCount + pendingReferralsCount + pendingPayoutsCount;
  const onlineServersCount = servers.filter((s) => s.status === 'online').length;
  const freeServersCount = servers.filter((s) => s.tier === 'free').length;
  const proServersCount = servers.filter((s) => s.tier === 'pro').length;
  const proUsersCount = users.filter((u) => u.plan === 'pro').length;

  const filteredPayments = useMemo(() => {
    const q = paySearch.trim().toLowerCase();
    return paymentRequests.filter((req) => {
      if (payStatusFilter !== 'all' && req.status !== payStatusFilter) return false;
      if (!q) return true;
      return (
        req.userEmail.toLowerCase().includes(q) ||
        req.transactionRef.toLowerCase().includes(q) ||
        req.assetLabel.toLowerCase().includes(q)
      );
    });
  }, [paySearch, payStatusFilter, paymentRequests]);

  const filteredReports = useMemo(() => {
    const q = ticketSearch.trim().toLowerCase();
    return reports.filter((r) => {
      if (ticketFilter !== 'all' && r.status !== ticketFilter) return false;
      if (ticketSeverityFilter !== 'all' && r.severity !== ticketSeverityFilter) return false;
      if (!q) return true;
      return (
        r.subject.toLowerCase().includes(q) ||
        r.userEmail.toLowerCase().includes(q) ||
        r.description.toLowerCase().includes(q)
      );
    });
  }, [reports, ticketFilter, ticketSearch, ticketSeverityFilter]);

  const filteredServers = useMemo(() => {
    const q = serverSearch.trim().toLowerCase();
    return servers.filter((s) => {
      if (serverContinentFilter !== 'all' && (s.continent || 'Europe') !== serverContinentFilter) {
        return false;
      }
      if (serverTierFilter !== 'all' && s.tier !== serverTierFilter) return false;
      if (serverStatusFilter !== 'all' && s.status !== serverStatusFilter) return false;
      if (!q) return true;
      return (
        s.country.toLowerCase().includes(q) ||
        s.city.toLowerCase().includes(q) ||
        s.regionCode.toLowerCase().includes(q) ||
        s.maskedIp.toLowerCase().includes(q)
      );
    });
  }, [serverContinentFilter, serverSearch, serverStatusFilter, serverTierFilter, servers]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return users.filter((u) => {
      if (userPlanFilter !== 'all' && u.plan !== userPlanFilter) return false;
      if (userStatusFilter !== 'all' && u.accountStatus !== userStatusFilter) return false;
      if (!q) return true;
      return (
        u.displayName.toLowerCase().includes(q) ||
        (u.username || '').toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.uid.toLowerCase().includes(q)
      );
    });
  }, [userPlanFilter, userSearch, userStatusFilter, users]);

  const handleSaveReport = async (report: IssueReportRecord) => {
    setBusyKey(report.id);
    try {
      const nextStatus = draftStatuses[report.id] ?? report.status;
      const nextResponse =
        draftResponses[report.id] !== undefined
          ? draftResponses[report.id]
          : report.adminResponse;
      await onUpdateReport(report.id, {
        status: nextStatus,
        severity: report.severity,
        adminResponse: nextResponse,
      });
      notify(`Updated ticket "${report.subject}".`);
    } finally {
      setBusyKey(null);
    }
  };

  const handleAddServer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCountry.trim() || !newCity.trim() || !newRegionCode.trim() || !newIp.trim()) return;
    const cleanId = newRegionCode
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9\-_]/g, '-');
    setBusyKey('add-server');
    try {
      await onUpsertServer({
        id: cleanId || `node-${Date.now()}`,
        country: newCountry.trim(),
        city: newCity.trim(),
        regionCode: newRegionCode.trim().toUpperCase(),
        continent: newContinent,
        flag: newFlag.trim() || '🌐',
        pingMs: 28,
        loadPercent: 18,
        maskedIp: newIp.trim(),
        tags: ['fast', 'streaming'],
        tier: newTier,
        bandwidthGbps: 10,
        status: 'online',
        multiHopSupported: true,
      });
      setNewCountry('');
      setNewCity('');
      setNewRegionCode('');
      setNewIp('');
      notify('New global VPN exit node published.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleSaveConfig = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setBusyKey('save-config');
    try {
      await onSavePaymentConfig(configDraft);
      notify('Payment gateways, crypto wallets, and platform settings saved live.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleQuickToggleGateway = async (
    key: 'cardEnabled' | 'walletEnabled' | 'cryptoEnabled' | 'manualEnabled'
  ) => {
    const next = { ...configDraft, [key]: !configDraft[key] };
    setConfigDraft(next);
    setBusyKey(`toggle-${key}`);
    try {
      await onSavePaymentConfig(next);
      notify(
        `${
          key === 'cardEnabled'
            ? 'Card checkout'
            : key === 'walletEnabled'
              ? 'Digital Wallet'
              : key === 'cryptoEnabled'
                ? 'Crypto Payment'
                : 'Manual Payment'
        } turned ${next[key] ? 'ON' : 'OFF'} across the app.`
      );
    } finally {
      setBusyKey(null);
    }
  };

  const handleEnableAllGateways = async () => {
    const next: PaymentConfig = {
      ...configDraft,
      cardEnabled: true,
      walletEnabled: true,
      cryptoEnabled: true,
      manualEnabled: true,
    };
    setConfigDraft(next);
    setBusyKey('enable-all-pay');
    try {
      await onSavePaymentConfig(next);
      notify('All 4 payment methods (Card, Wallet, Crypto, Manual) enabled.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleToggleAffiliateProgram = async () => {
    const next: AffiliateConfig = {
      ...affDraft,
      programEnabled: !affDraft.programEnabled,
    };
    setAffDraft(next);
    setBusyKey('toggle-aff-program');
    try {
      await onSaveAffiliateConfig(next);
      notify(`Affiliate & Refer Program turned ${next.programEnabled ? 'ON' : 'OFF'}.`);
    } finally {
      setBusyKey(null);
    }
  };

  const handleToggleAffiliateAutoMode = async () => {
    const nextMode = affDraft.approvalMode === 'automatic' ? 'manual' : 'automatic';
    const next: AffiliateConfig = {
      ...affDraft,
      approvalMode: nextMode,
    };
    setAffDraft(next);
    setBusyKey('toggle-aff-mode');
    try {
      await onSaveAffiliateConfig(next);
      notify(
        nextMode === 'automatic'
          ? 'Automatic Affiliate & Referral Approval turned ON.'
          : 'Manual Admin Approval mode enabled for Affiliates & Referrals.'
      );
    } finally {
      setBusyKey(null);
    }
  };

  const handleSaveAffiliateConfigForm = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setBusyKey('save-aff-config');
    try {
      await onSaveAffiliateConfig(affDraft);
      notify('Affiliate & Refer program configuration saved live.');
    } finally {
      setBusyKey(null);
    }
  };

  const gatewayCards = [
    {
      key: 'cardEnabled' as const,
      label: 'Credit / Debit Card',
      desc: 'Instant card checkout option in the Pro Upgrade modal.',
      icon: <CreditCard className="h-4 w-4" />,
    },
    {
      key: 'walletEnabled' as const,
      label: 'Digital Wallet (Apple Pay / Google Pay)',
      desc: 'One-tap mobile & desktop wallet checkout option.',
      icon: <Wallet className="h-4 w-4" />,
    },
    {
      key: 'cryptoEnabled' as const,
      label: 'Crypto Payment (USDT TRC20 · BTC · ETH)',
      desc: 'Show your wallet addresses and accept TXID verification proofs.',
      icon: <Bitcoin className="h-4 w-4" />,
    },
    {
      key: 'manualEnabled' as const,
      label: 'Manual Payment (Bank Wire / Wise / Local Transfer)',
      desc: 'Display custom payment instructions and accept receipt reference IDs.',
      icon: <Banknote className="h-4 w-4" />,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header + 3-Dot Admin Action Menu */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-white">
            Admin Control Center
          </h2>
          <p className="mt-0.5 text-sm text-slate-400">
            Manage global Free &amp; Paid countries, toggle Crypto &amp; Manual payments, approve
            Pro orders, and monitor user support.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
          <button
            type="button"
            onClick={async () => {
              setBusyKey('seed');
              try {
                await onSeedServers(true);
                notify('Published full 21-country global server fleet to Firestore.');
              } finally {
                setBusyKey(null);
              }
            }}
            disabled={busyKey === 'seed'}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-[#00E5FF]/35 bg-[#00E5FF]/10 px-4 py-2 text-xs font-semibold text-[#00E5FF] hover:bg-[#00E5FF]/20 whitespace-nowrap shrink-0"
          >
            <Database className="h-3.5 w-3.5" />
            <span>{busyKey === 'seed' ? 'Publishing...' : 'Publish All 21+ Countries'}</span>
          </button>

          <ActionMenu
            ariaLabel="Admin quick actions"
            items={[
              {
                id: 'adm-enable-pay',
                label: 'Turn All 4 Payment Methods ON',
                icon: <CreditCard className="h-3.5 w-3.5" />,
                onSelect: () => void handleEnableAllGateways(),
              },
              {
                id: 'adm-add-node',
                label: 'Jump to Add Country Node',
                icon: <Plus className="h-3.5 w-3.5" />,
                onSelect: () => {
                  setSubTab('servers');
                  setAddNodeOpen(true);
                },
              },
              {
                id: 'adm-clear-banner',
                label: 'Clear Maintenance Banner',
                icon: <XCircle className="h-3.5 w-3.5" />,
                onSelect: async () => {
                  const next = { ...configDraft, maintenanceBanner: '' };
                  setConfigDraft(next);
                  await onSavePaymentConfig(next);
                  notify('Maintenance banner cleared.');
                },
              },
            ]}
          />
        </div>
      </div>

      {toast && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-[#00E5FF]/35 bg-[#00E5FF]/10 px-4 py-3 text-xs text-[#00E5FF]"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {/* Admin KPI Summary Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-white/[0.08] overflow-hidden rounded-2xl border border-white/[0.08]">
        <button
          type="button"
          onClick={() => setSubTab('users')}
          className="bg-[#0E1420] p-4 sm:p-5 text-left hover:bg-white/[0.02] transition-colors"
        >
          <div className="text-xs text-slate-400">Users · Pro Accounts</div>
          <div className="mt-1 font-mono text-xl sm:text-2xl font-bold text-white tabular-nums">
            {users.length}{' '}
            <span className="text-xs sm:text-sm font-medium text-[#00E5FF]">({proUsersCount} Pro)</span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setSubTab('payments')}
          className="bg-[#0E1420] p-4 sm:p-5 text-left hover:bg-white/[0.02] transition-colors"
        >
          <div className="text-xs text-slate-400">Pending Pay Approvals</div>
          <div className="mt-1 font-mono text-xl sm:text-2xl font-bold text-[#00E5FF] tabular-nums">
            {pendingPaymentsCount}
          </div>
        </button>

        <button
          type="button"
          onClick={() => setSubTab('servers')}
          className="bg-[#0E1420] p-4 sm:p-5 text-left hover:bg-white/[0.02] transition-colors"
        >
          <div className="text-xs text-slate-400">Nodes Online (Free / Pro)</div>
          <div className="mt-1 font-mono text-xl sm:text-2xl font-bold text-white tabular-nums">
            {onlineServersCount}/{servers.length}{' '}
            <span className="text-xs font-normal text-slate-400">
              ({freeServersCount}F·{proServersCount}P)
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setSubTab('tickets')}
          className="bg-[#0E1420] p-4 sm:p-5 text-left hover:bg-white/[0.02] transition-colors"
        >
          <div className="text-xs text-slate-400">Open Issue Tickets</div>
          <div className="mt-1 font-mono text-xl sm:text-2xl font-bold text-[#A78BFA] tabular-nums">
            {openTicketsCount}
          </div>
        </button>
      </section>

      {/* Mobile Section Dropdown + Horizontal Slidebar Sub-Navigation */}
      <div className="space-y-3">
        <div className="sm:hidden">
          <label htmlFor="admin-mobile-section" className="sr-only">
            Select admin section
          </label>
          <select
            id="admin-mobile-section"
            value={subTab}
            onChange={(e) => setSubTab(e.target.value as AdminSubTab)}
            className="zeno-select h-11 w-full rounded-xl border border-white/10 bg-[#0E1420] px-3.5 text-sm font-medium text-white focus:border-[#00E5FF]/60 focus:outline-none"
          >
            <option value="overview">Overview Dashboard</option>
            <option value="payments">Payments &amp; Platform ({pendingPaymentsCount} pending)</option>
            <option value="coupons">Promo Coupons ({promoCoupons.length})</option>
            <option value="affiliate">
              Affiliate &amp; Refer ({totalAffiliatePendingCount} pending)
            </option>
            <option value="servers">Global Fleet ({servers.length} nodes)</option>
            <option value="tickets">Issue Queue ({openTicketsCount} open)</option>
            <option value="users">Users &amp; RBAC ({users.length})</option>
            <option value="audit">Broadcast &amp; Audit ({auditLogs.length})</option>
          </select>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto rounded-xl border border-white/[0.08] bg-[#0E1420] p-1">
          {(
            [
              {
                id: 'overview',
                label: 'Overview',
                icon: <LayoutDashboard className="h-3.5 w-3.5" />,
              },
              {
                id: 'payments',
                label: `Payments (${pendingPaymentsCount})`,
                icon: <CreditCard className="h-3.5 w-3.5" />,
              },
              {
                id: 'coupons',
                label: `Coupons (${promoCoupons.length})`,
                icon: <Tag className="h-3.5 w-3.5" />,
              },
              {
                id: 'affiliate',
                label: `Affiliate (${totalAffiliatePendingCount})`,
                icon: <Gift className="h-3.5 w-3.5" />,
              },
              {
                id: 'servers',
                label: `Fleet (${servers.length})`,
                icon: <Server className="h-3.5 w-3.5" />,
              },
              {
                id: 'tickets',
                label: `Issues (${reports.length})`,
                icon: <ShieldCheck className="h-3.5 w-3.5" />,
              },
              {
                id: 'users',
                label: `Users (${users.length})`,
                icon: <Users className="h-3.5 w-3.5" />,
              },
              {
                id: 'audit',
                label: `Audit & Notify`,
                icon: <ScrollText className="h-3.5 w-3.5" />,
              },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              className={`inline-flex min-h-[40px] shrink-0 items-center gap-2 rounded-lg px-4 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                subTab === tab.id ? 'bg-[#7C3AED] text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Sub-tab 0: Admin Overview Dashboard */}
      {subTab === 'overview' && (
        <div className="space-y-6">
          {/* Quick Action Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-2xl border border-white/[0.08] bg-[#0E1420] p-5 flex flex-col justify-between gap-4">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-[#00E5FF]">Payment Gateways &amp; Orders</span>
                  <span className="font-mono text-xs text-slate-400">
                    {pendingPaymentsCount} pending
                  </span>
                </div>
                <h3 className="font-display text-base font-semibold text-white">
                  Toggle Card, Wallet, Crypto &amp; Manual Pay
                </h3>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Approve crypto TXID / bank transfers to activate Pro accounts immediately, or turn
                  individual payment options on/off.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSubTab('payments')}
                className="inline-flex min-h-[42px] items-center justify-between rounded-xl border border-white/10 bg-[#090D16] px-4 text-xs font-semibold text-white hover:border-[#00E5FF]/40 hover:text-[#00E5FF]"
              >
                <span>Open Payments &amp; Gateways</span>
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            <div className="rounded-2xl border border-white/[0.08] bg-[#0E1420] p-5 flex flex-col justify-between gap-4">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-[#A78BFA]">Worldwide Server Fleet</span>
                  <span className="font-mono text-xs text-slate-400">
                    {freeServersCount} Free · {proServersCount} Pro
                  </span>
                </div>
                <h3 className="font-display text-base font-semibold text-white">
                  Manage 21+ Country Exit Nodes
                </h3>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Switch any country between Free VPN and Paid Pro, toggle online/maintenance mode,
                  or publish new global server nodes.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSubTab('servers')}
                className="inline-flex min-h-[42px] items-center justify-between rounded-xl border border-white/10 bg-[#090D16] px-4 text-xs font-semibold text-white hover:border-[#00E5FF]/40 hover:text-[#00E5FF]"
              >
                <span>Manage Country Nodes</span>
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Instant Gateway ON/OFF Switches on Overview */}
          <section className="rounded-2xl border border-white/[0.08] bg-[#0E1420] divide-y divide-white/[0.07]">
            <div className="flex items-center justify-between px-5 py-4">
              <div>
                <h3 className="font-display text-base font-semibold text-white">
                  Quick Checkout Method Switches
                </h3>
                <p className="text-xs text-slate-400">
                  Changes apply immediately across the Plans &amp; Upgrade modal.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSubTab('payments')}
                className="text-xs font-medium text-[#00E5FF] hover:underline whitespace-nowrap"
              >
                Edit Wallets &amp; Prices
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-px bg-white/[0.07]">
              {gatewayCards.map((item) => {
                const enabled = configDraft[item.key];
                return (
                  <div
                    key={item.key}
                    className="bg-[#0E1420] flex items-center justify-between gap-3 px-5 py-4"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${
                          enabled
                            ? 'border-[#00E5FF]/40 bg-[#00E5FF]/10 text-[#00E5FF]'
                            : 'border-white/10 bg-[#090D16] text-slate-400'
                        }`}
                      >
                        {item.icon}
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs sm:text-sm font-medium text-white truncate">
                          {item.label}
                        </div>
                        <div className="text-[11px] font-mono text-slate-400">
                          Status: {enabled ? 'Active' : 'Disabled'}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      role="switch"
                      aria-checked={enabled}
                      disabled={busyKey === `toggle-${item.key}`}
                      onClick={() => handleQuickToggleGateway(item.key)}
                      className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition-colors ${
                        enabled
                          ? 'border-[#00E5FF]/60 bg-[#00E5FF]'
                          : 'border-white/15 bg-[#090D16]'
                      }`}
                    >
                      <span
                        className={`inline-block h-5 w-5 transform rounded-full transition-transform ${
                          enabled ? 'translate-x-6 bg-[#090D16]' : 'translate-x-1 bg-slate-400'
                        }`}
                      />
                    </button>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Quick Affiliate & Refer ON/OFF + Approval Mode Switches on Overview */}
          <section className="rounded-2xl border border-white/[0.08] bg-[#0E1420] divide-y divide-white/[0.07]">
            <div className="flex items-center justify-between px-5 py-4">
              <div>
                <h3 className="font-display text-base font-semibold text-white">
                  Affiliate &amp; Refer Program Controls
                </h3>
                <p className="text-xs text-slate-400">
                  Turn the program ON/OFF or switch between Automatic and Manual admin approval.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSubTab('affiliate')}
                className="text-xs font-medium text-[#00E5FF] hover:underline whitespace-nowrap"
              >
                Open Affiliate Queues ({totalAffiliatePendingCount})
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-px bg-white/[0.07]">
              <div className="bg-[#0E1420] flex items-center justify-between gap-3 px-5 py-4">
                <div>
                  <div className="text-xs sm:text-sm font-medium text-white">
                    Affiliate &amp; Refer Program
                  </div>
                  <div className="text-[11px] font-mono text-slate-400">
                    Status: {affDraft.programEnabled ? 'ON (Active)' : 'OFF (Paused)'}
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={affDraft.programEnabled}
                  disabled={busyKey === 'toggle-aff-program'}
                  onClick={() => void handleToggleAffiliateProgram()}
                  className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition-colors ${
                    affDraft.programEnabled
                      ? 'border-[#00E5FF]/60 bg-[#00E5FF]'
                      : 'border-white/15 bg-[#090D16]'
                  }`}
                >
                  <span
                    className={`inline-block h-5 w-5 transform rounded-full transition-transform ${
                      affDraft.programEnabled
                        ? 'translate-x-6 bg-[#090D16]'
                        : 'translate-x-1 bg-slate-400'
                    }`}
                  />
                </button>
              </div>

              <div className="bg-[#0E1420] flex items-center justify-between gap-3 px-5 py-4">
                <div>
                  <div className="text-xs sm:text-sm font-medium text-white">
                    Automatic Approval Mode
                  </div>
                  <div className="text-[11px] font-mono text-slate-400">
                    Mode:{' '}
                    {affDraft.approvalMode === 'automatic'
                      ? 'Automatic ON (Instant)'
                      : 'Manual Review Only'}
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={affDraft.approvalMode === 'automatic'}
                  disabled={busyKey === 'toggle-aff-mode'}
                  onClick={() => void handleToggleAffiliateAutoMode()}
                  className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition-colors ${
                    affDraft.approvalMode === 'automatic'
                      ? 'border-[#00E5FF]/60 bg-[#00E5FF]'
                      : 'border-white/15 bg-[#090D16]'
                  }`}
                >
                  <span
                    className={`inline-block h-5 w-5 transform rounded-full transition-transform ${
                      affDraft.approvalMode === 'automatic'
                        ? 'translate-x-6 bg-[#090D16]'
                        : 'translate-x-1 bg-slate-400'
                    }`}
                  />
                </button>
              </div>
            </div>
          </section>

          {/* Quick Platform Speed Cap Slider + Banner */}
          <section className="rounded-2xl border border-white/[0.08] bg-[#0E1420] p-5 sm:p-6 space-y-4">
            <div className="flex items-center gap-2.5">
              <Sliders className="h-4 w-4 text-[#00E5FF]" />
              <h3 className="font-display text-base font-semibold text-white">
                Quick Free-Tier Speed Cap &amp; Site Notice
              </h3>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-end">
              <div>
                <div className="flex items-center justify-between text-xs mb-2">
                  <span className="text-slate-300 font-medium">Free VPN Speed Cap</span>
                  <span className="font-mono text-[#00E5FF] font-semibold tabular-nums">
                    {configDraft.freeUserSpeedCapMbps} Mbps
                  </span>
                </div>
                <input
                  type="range"
                  min={10}
                  max={300}
                  step={5}
                  value={Math.min(300, Math.max(10, configDraft.freeUserSpeedCapMbps))}
                  onChange={(e) =>
                    setConfigDraft((prev) => ({
                      ...prev,
                      freeUserSpeedCapMbps: Number(e.target.value),
                    }))
                  }
                  className="zeno-slider w-full"
                />
              </div>

              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  type="text"
                  maxLength={240}
                  placeholder="Optional global maintenance / promo banner..."
                  value={configDraft.maintenanceBanner}
                  onChange={(e) =>
                    setConfigDraft((prev) => ({ ...prev, maintenanceBanner: e.target.value }))
                  }
                  className="h-10 flex-1 rounded-xl border border-white/10 bg-[#090D16] px-3 text-xs text-white placeholder:text-slate-500"
                />
                <button
                  type="button"
                  disabled={busyKey === 'save-config'}
                  onClick={() => void handleSaveConfig()}
                  className="min-h-[40px] rounded-xl bg-[#00E5FF] px-4 text-xs font-semibold text-[#0A0E17] hover:bg-cyan-300 disabled:opacity-60 whitespace-nowrap"
                >
                  {busyKey === 'save-config' ? 'Saving...' : 'Save Live'}
                </button>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* Sub-tab 1: Payment Gateways On/Off, Crypto/Manual Config & Approvals */}
      {subTab === 'payments' && (
        <div className="space-y-6">
          {/* Quick On/Off Switches for Every Payment Method */}
          <section className="rounded-2xl border border-white/[0.08] bg-[#0E1420] divide-y divide-white/[0.07]">
            <div className="px-5 py-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-base font-semibold text-white">
                  Checkout Payment Methods (Live On / Off)
                </h3>
                <p className="text-xs text-slate-400">
                  Instantly turn each payment method on or off across the ZenoPass checkout screen.
                </p>
              </div>
              <button
                type="button"
                disabled={busyKey === 'enable-all-pay'}
                onClick={() => void handleEnableAllGateways()}
                className="self-start sm:self-auto rounded-lg border border-[#00E5FF]/35 bg-[#00E5FF]/10 px-3 py-1.5 text-xs font-medium text-[#00E5FF] hover:bg-[#00E5FF]/20"
              >
                Turn All ON
              </button>
            </div>

            {gatewayCards.map((item) => {
              const enabled = configDraft[item.key];
              return (
                <div
                  key={item.key}
                  className="flex items-center justify-between gap-4 px-5 py-4 sm:px-6"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div
                      className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${
                        enabled
                          ? 'border-[#00E5FF]/40 bg-[#00E5FF]/10 text-[#00E5FF]'
                          : 'border-white/10 bg-[#090D16] text-slate-400'
                      }`}
                    >
                      {item.icon}
                    </div>
                    <div>
                      <div className="text-sm font-medium text-white">{item.label}</div>
                      <div className="text-xs text-slate-400">{item.desc}</div>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <span
                      className={`font-mono text-xs font-semibold ${
                        enabled ? 'text-[#00E5FF]' : 'text-slate-500'
                      }`}
                    >
                      {enabled ? 'ON' : 'OFF'}
                    </span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={enabled}
                      disabled={busyKey === `toggle-${item.key}`}
                      onClick={() => handleQuickToggleGateway(item.key)}
                      className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition-colors ${
                        enabled
                          ? 'border-[#00E5FF]/60 bg-[#00E5FF]'
                          : 'border-white/15 bg-[#090D16]'
                      }`}
                    >
                      <span
                        className={`inline-block h-5 w-5 transform rounded-full transition-transform ${
                          enabled ? 'translate-x-6 bg-[#090D16]' : 'translate-x-1 bg-slate-400'
                        }`}
                      />
                    </button>
                  </div>
                </div>
              );
            })}
          </section>

          {/* Crypto Wallets, Manual Instructions, Pricing & Platform Controls */}
          <form
            onSubmit={handleSaveConfig}
            className="rounded-2xl border border-white/[0.08] bg-[#0E1420] p-5 sm:p-6 space-y-5"
          >
            <div>
              <h3 className="font-display text-base font-semibold text-white">
                Crypto Wallets, Manual Instructions &amp; Platform Controls
              </h3>
              <p className="text-xs text-slate-400">
                Customize receiving wallet addresses, bank instructions, pricing, free-tier speed
                cap slider, and site-wide maintenance notice.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1.5">
                  USDT (TRC20) Address
                </label>
                <input
                  type="text"
                  maxLength={140}
                  value={configDraft.usdtTrc20Address}
                  onChange={(e) =>
                    setConfigDraft((prev) => ({ ...prev, usdtTrc20Address: e.target.value }))
                  }
                  className="h-10 w-full rounded-xl border border-white/10 bg-[#090D16] px-3 text-xs font-mono text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1.5">
                  Bitcoin (BTC) Address
                </label>
                <input
                  type="text"
                  maxLength={140}
                  value={configDraft.btcAddress}
                  onChange={(e) =>
                    setConfigDraft((prev) => ({ ...prev, btcAddress: e.target.value }))
                  }
                  className="h-10 w-full rounded-xl border border-white/10 bg-[#090D16] px-3 text-xs font-mono text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1.5">
                  Ethereum (ETH) Address
                </label>
                <input
                  type="text"
                  maxLength={140}
                  value={configDraft.ethAddress}
                  onChange={(e) =>
                    setConfigDraft((prev) => ({ ...prev, ethAddress: e.target.value }))
                  }
                  className="h-10 w-full rounded-xl border border-white/10 bg-[#090D16] px-3 text-xs font-mono text-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">
                Manual Payment Instructions (Bank / Wire / Mobile Transfer)
              </label>
              <textarea
                rows={3}
                maxLength={800}
                value={configDraft.manualInstructions}
                onChange={(e) =>
                  setConfigDraft((prev) => ({ ...prev, manualInstructions: e.target.value }))
                }
                className="w-full rounded-xl border border-white/10 bg-[#090D16] p-3 text-xs text-white"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1.5">
                  Monthly Pro Price (USD)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  max={999}
                  value={configDraft.monthlyPriceUsd}
                  onChange={(e) =>
                    setConfigDraft((prev) => ({
                      ...prev,
                      monthlyPriceUsd: Number(e.target.value),
                    }))
                  }
                  className="h-10 w-full rounded-xl border border-white/10 bg-[#090D16] px-3 text-xs font-mono text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1.5">
                  Yearly Pro Price (USD)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  max={9999}
                  value={configDraft.yearlyPriceUsd}
                  onChange={(e) =>
                    setConfigDraft((prev) => ({
                      ...prev,
                      yearlyPriceUsd: Number(e.target.value),
                    }))
                  }
                  className="h-10 w-full rounded-xl border border-white/10 bg-[#090D16] px-3 text-xs font-mono text-white"
                />
              </div>

              <div>
                <div className="flex items-center justify-between text-xs font-medium text-slate-400 mb-1.5">
                  <span>Free VPN Speed Cap (Mbps)</span>
                  <span className="font-mono text-[#00E5FF] tabular-nums">
                    {configDraft.freeUserSpeedCapMbps} Mbps
                  </span>
                </div>
                <div className="flex items-center gap-2.5">
                  <input
                    type="range"
                    min={10}
                    max={300}
                    step={5}
                    value={Math.min(300, Math.max(10, configDraft.freeUserSpeedCapMbps))}
                    onChange={(e) =>
                      setConfigDraft((prev) => ({
                        ...prev,
                        freeUserSpeedCapMbps: Number(e.target.value),
                      }))
                    }
                    className="zeno-slider flex-1"
                  />
                  <input
                    type="number"
                    min={5}
                    max={10000}
                    value={configDraft.freeUserSpeedCapMbps}
                    onChange={(e) =>
                      setConfigDraft((prev) => ({
                        ...prev,
                        freeUserSpeedCapMbps: Number(e.target.value),
                      }))
                    }
                    className="h-10 w-20 rounded-xl border border-white/10 bg-[#090D16] px-2 text-xs font-mono text-white"
                  />
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">
                Global Maintenance / Announcement Banner (leave blank to hide)
              </label>
              <input
                type="text"
                maxLength={240}
                placeholder="e.g., Scheduled WireGuard upgrade on Zurich cluster at 02:00 UTC"
                value={configDraft.maintenanceBanner}
                onChange={(e) =>
                  setConfigDraft((prev) => ({ ...prev, maintenanceBanner: e.target.value }))
                }
                className="h-10 w-full rounded-xl border border-white/10 bg-[#090D16] px-3 text-xs text-white placeholder:text-slate-500"
              />
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={busyKey === 'save-config'}
                className="min-h-[42px] rounded-xl bg-[#00E5FF] px-5 py-2 text-xs font-semibold text-[#0A0E17] hover:bg-cyan-300 disabled:opacity-60"
              >
                {busyKey === 'save-config' ? 'Saving...' : 'Save Payment & Platform Settings'}
              </button>
            </div>
          </form>

          {/* Pending & Historical Crypto / Manual Payment Requests */}
          <section className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h3 className="font-display text-base font-semibold text-white">
                Crypto &amp; Manual Payment Verification Queue ({filteredPayments.length})
              </h3>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative flex-1 sm:w-56">
                  <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Search email or TXID..."
                    value={paySearch}
                    onChange={(e) => setPaySearch(e.target.value)}
                    className="h-9 w-full rounded-xl border border-white/10 bg-[#0E1420] pl-8 pr-3 text-xs text-white placeholder:text-slate-500"
                  />
                </div>
                <select
                  aria-label="Filter payments by status"
                  value={payStatusFilter}
                  onChange={(e) =>
                    setPayStatusFilter(
                      e.target.value as 'all' | 'pending' | 'approved' | 'rejected'
                    )
                  }
                  className="zeno-select h-9 rounded-xl border border-white/10 bg-[#0E1420] px-3 text-xs text-white"
                >
                  <option value="all">All Statuses</option>
                  <option value="pending">Pending</option>
                  <option value="approved">Approved</option>
                  <option value="rejected">Rejected</option>
                </select>
                <button
                  type="button"
                  onClick={() => {
                    downloadCsvFile(
                      'zenopass-payments.csv',
                      ['ID', 'User Email', 'Method', 'Asset', 'Cycle', 'USD', 'TX Ref', 'Status', 'Note'],
                      filteredPayments.map((r) => [
                        r.id,
                        r.userEmail,
                        r.method,
                        r.assetLabel,
                        r.billingCycle,
                        r.amountUsd.toFixed(2),
                        r.transactionRef,
                        r.status,
                        r.note,
                      ])
                    );
                    notify(`Exported ${filteredPayments.length} payments to CSV.`);
                  }}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/10 bg-[#0E1420] px-3 text-xs font-medium text-slate-200 hover:border-[#00E5FF]/40 hover:text-[#00E5FF]"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Export CSV</span>
                </button>
              </div>
            </div>

            {filteredPayments.length === 0 ? (
              <div className="rounded-2xl border border-white/[0.08] bg-[#0E1420] p-8 text-center text-sm text-slate-400">
                No crypto or manual payment submissions match this filter.
              </div>
            ) : (
              <div className="space-y-3">
                {filteredPayments.map((req) => (
                  <div
                    key={req.id}
                    className="rounded-2xl border border-white/[0.08] bg-[#0E1420] p-5 space-y-3"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-white">
                          <span className="break-all">{req.userEmail}</span>
                          <span className="text-slate-500">·</span>
                          <span className="capitalize text-[#00E5FF]">
                            {req.method} ({req.assetLabel})
                          </span>
                          <span className="text-slate-500">·</span>
                          <span className="font-mono">${req.amountUsd.toFixed(2)}</span>
                          <span className="text-xs font-normal text-slate-400 capitalize">
                            ({req.billingCycle})
                          </span>
                        </div>
                        <div className="text-xs font-mono text-slate-300 break-all">
                          TX / Ref: {req.transactionRef}
                        </div>
                        {req.note && (
                          <div className="text-xs text-slate-400 break-words">
                            User note: {req.note}
                          </div>
                        )}
                      </div>

                      <span
                        className={`text-xs font-semibold capitalize shrink-0 ${
                          req.status === 'approved'
                            ? 'text-[#00E5FF]'
                            : req.status === 'rejected'
                              ? 'text-rose-300'
                              : 'text-amber-300'
                        }`}
                      >
                        {req.status}
                      </span>
                    </div>

                    {req.status === 'pending' && (
                      <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
                        <input
                          type="text"
                          value={payAdminNotes[req.id] ?? ''}
                          onChange={(e) =>
                            setPayAdminNotes((prev) => ({ ...prev, [req.id]: e.target.value }))
                          }
                          placeholder="Optional verification note for user..."
                          className="h-10 flex-1 rounded-xl border border-white/10 bg-[#090D16] px-3 text-xs text-white placeholder:text-slate-500"
                        />
                        <button
                          type="button"
                          disabled={busyKey === req.id}
                          onClick={async () => {
                            setBusyKey(req.id);
                            try {
                              await onResolvePaymentRequest(
                                req,
                                'approved',
                                payAdminNotes[req.id] || 'Payment verified — Pro activated.'
                              );
                              notify(`Approved payment & upgraded ${req.userEmail} to Pro.`);
                            } finally {
                              setBusyKey(null);
                            }
                          }}
                          className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-[#00E5FF] px-4 text-xs font-semibold text-[#0A0E17] hover:bg-cyan-300 disabled:opacity-60"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>Approve &amp; Activate Pro</span>
                        </button>
                        <button
                          type="button"
                          disabled={busyKey === req.id}
                          onClick={async () => {
                            setBusyKey(req.id);
                            try {
                              await onResolvePaymentRequest(
                                req,
                                'rejected',
                                payAdminNotes[req.id] || 'Transaction reference not found.'
                              );
                              notify(`Rejected payment request from ${req.userEmail}.`);
                            } finally {
                              setBusyKey(null);
                            }
                          }}
                          className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 text-xs font-semibold text-rose-200 hover:bg-rose-500/20 disabled:opacity-60"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          <span>Reject</span>
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* Sub-tab: Promo Coupons CRUD */}
      {subTab === 'coupons' && (
        <div className="space-y-6">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const clean = normalizeCouponCode(couponCodeDraft);
              if (clean.length < 3) {
                notify('Coupon code must be 3–24 letters/numbers.');
                return;
              }
              setBusyKey('create-coupon');
              try {
                await onUpsertCoupon({
                  code: clean,
                  discountPercent: couponDiscountDraft,
                  active: true,
                  maxUses: couponMaxUsesDraft,
                  note: couponNoteDraft,
                  isNew: !promoCoupons.some((c) => c.code === clean),
                });
                setCouponCodeDraft('');
                setCouponNoteDraft('');
                notify(`Saved promo coupon "${clean}" (${couponDiscountDraft}% OFF).`);
              } catch (err: unknown) {
                notify(err instanceof Error ? err.message : 'Unable to save promo coupon.');
              } finally {
                setBusyKey(null);
              }
            }}
            className="rounded-2xl border border-white/[0.08] bg-[#0E1420] p-5 sm:p-6 space-y-4"
          >
            <div>
              <h3 className="font-display text-base font-semibold text-white">
                Create Promotional Discount Code
              </h3>
              <p className="text-xs text-slate-400">
                Customers can enter these codes in the Plans upgrade modal for instant percentage discounts.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs text-slate-400 mb-1.5">Coupon Code</label>
                <input
                  type="text"
                  required
                  maxLength={24}
                  value={couponCodeDraft}
                  onChange={(e) => setCouponCodeDraft(normalizeCouponCode(e.target.value))}
                  placeholder="e.g. ZENO25"
                  className="h-10 w-full rounded-xl border border-white/10 bg-[#090D16] px-3 text-xs font-mono text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1.5">Discount (%)</label>
                <input
                  type="number"
                  min={1}
                  max={90}
                  value={couponDiscountDraft}
                  onChange={(e) => setCouponDiscountDraft(Number(e.target.value))}
                  className="h-10 w-full rounded-xl border border-white/10 bg-[#090D16] px-3 text-xs font-mono text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1.5">Max Uses</label>
                <input
                  type="number"
                  min={1}
                  max={100000}
                  value={couponMaxUsesDraft}
                  onChange={(e) => setCouponMaxUsesDraft(Number(e.target.value))}
                  className="h-10 w-full rounded-xl border border-white/10 bg-[#090D16] px-3 text-xs font-mono text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1.5">Campaign Note</label>
                <input
                  type="text"
                  maxLength={200}
                  value={couponNoteDraft}
                  onChange={(e) => setCouponNoteDraft(e.target.value)}
                  placeholder="Holiday / Launch offer"
                  className="h-10 w-full rounded-xl border border-white/10 bg-[#090D16] px-3 text-xs text-white"
                />
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={busyKey === 'create-coupon'}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#00E5FF] px-4 text-xs font-semibold text-[#0A0E17] hover:bg-cyan-300 disabled:opacity-60"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{busyKey === 'create-coupon' ? 'Saving...' : 'Publish Promo Code'}</span>
              </button>
            </div>
          </form>

          <section className="rounded-2xl border border-white/[0.08] bg-[#0E1420] overflow-hidden">
            <div className="border-b border-white/[0.08] px-5 py-3.5 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-white">Active &amp; Paused Promo Coupons</h3>
              <span className="font-mono text-xs text-slate-400">{promoCoupons.length} total</span>
            </div>

            {promoCoupons.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-400">
                No promo codes published yet.
              </div>
            ) : (
              <div className="divide-y divide-white/[0.06]">
                {promoCoupons.map((c) => (
                  <div
                    key={c.code}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-4"
                  >
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-sm font-bold text-[#00E5FF]">{c.code}</span>
                        <span className="font-mono text-xs font-semibold text-white">
                          -{c.discountPercent}% OFF
                        </span>
                        <span
                          className={`text-[11px] font-mono ${
                            c.active ? 'text-emerald-300' : 'text-slate-500'
                          }`}
                        >
                          ({c.active ? 'Active' : 'Paused'})
                        </span>
                      </div>
                      <div className="text-xs text-slate-400">
                        Used <span className="font-mono text-slate-200">{c.usedCount}/{c.maxUses}</span>
                        {c.note ? ` · ${c.note}` : ''}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={busyKey === `cpn_${c.code}`}
                        onClick={async () => {
                          setBusyKey(`cpn_${c.code}`);
                          try {
                            await onUpsertCoupon({
                              code: c.code,
                              discountPercent: c.discountPercent,
                              active: !c.active,
                              maxUses: c.maxUses,
                              note: c.note,
                              existingUsedCount: c.usedCount,
                            });
                            notify(`Coupon ${c.code} ${!c.active ? 'activated' : 'paused'}.`);
                          } finally {
                            setBusyKey(null);
                          }
                        }}
                        className="min-h-[36px] rounded-lg border border-white/10 bg-[#090D16] px-3 text-xs font-medium text-slate-200 hover:border-[#00E5FF]/40"
                      >
                        {c.active ? 'Pause' : 'Activate'}
                      </button>
                      <button
                        type="button"
                        disabled={busyKey === `cpn_del_${c.code}`}
                        onClick={async () => {
                          setBusyKey(`cpn_del_${c.code}`);
                          try {
                            await onDeleteCoupon(c.code);
                            notify(`Deleted coupon ${c.code}.`);
                          } finally {
                            setBusyKey(null);
                          }
                        }}
                        aria-label={`Delete coupon ${c.code}`}
                        className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-[#090D16] text-slate-400 hover:border-rose-500/40 hover:text-rose-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* Sub-tab 1B: Affiliate & Refer Program ON/OFF + Manual/Automatic Approvals */}
      {subTab === 'affiliate' && (
        <div className="space-y-6">
          {/* Master Program Switches */}
          <section className="rounded-2xl border border-white/[0.08] bg-[#0E1420] divide-y divide-white/[0.07]">
            <div className="px-5 py-4 sm:px-6">
              <h3 className="font-display text-base font-semibold text-white">
                Affiliate &amp; Refer Program Controls (Live ON / OFF &amp; Approval Mode)
              </h3>
              <p className="text-xs text-slate-400">
                Enable or pause the entire referral system, and switch between Automatic approval and
                Manual admin verification.
              </p>
            </div>

            <div className="flex items-center justify-between gap-4 px-5 py-4 sm:px-6">
              <div>
                <div className="text-sm font-medium text-white">
                  Enable Affiliate &amp; Refer Program
                </div>
                <div className="text-xs text-slate-400">
                  When OFF, new partner signups and invite redemptions are paused site-wide.
                </div>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <span
                  className={`font-mono text-xs font-semibold ${
                    affDraft.programEnabled ? 'text-[#00E5FF]' : 'text-slate-500'
                  }`}
                >
                  {affDraft.programEnabled ? 'ON' : 'OFF'}
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={affDraft.programEnabled}
                  disabled={busyKey === 'toggle-aff-program'}
                  onClick={() => void handleToggleAffiliateProgram()}
                  className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition-colors ${
                    affDraft.programEnabled
                      ? 'border-[#00E5FF]/60 bg-[#00E5FF]'
                      : 'border-white/15 bg-[#090D16]'
                  }`}
                >
                  <span
                    className={`inline-block h-5 w-5 transform rounded-full transition-transform ${
                      affDraft.programEnabled
                        ? 'translate-x-6 bg-[#090D16]'
                        : 'translate-x-1 bg-slate-400'
                    }`}
                  />
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between gap-4 px-5 py-4 sm:px-6">
              <div>
                <div className="text-sm font-medium text-white">
                  Automatic Approval Mode (vs Manual Review)
                </div>
                <div className="text-xs text-slate-400">
                  Turn ON for instant automatic approval of new affiliates &amp; referrals, or OFF
                  to review and approve them manually below.
                </div>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <span
                  className={`font-mono text-xs font-semibold ${
                    affDraft.approvalMode === 'automatic' ? 'text-[#00E5FF]' : 'text-amber-300'
                  }`}
                >
                  {affDraft.approvalMode === 'automatic' ? 'AUTO ON' : 'MANUAL'}
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={affDraft.approvalMode === 'automatic'}
                  disabled={busyKey === 'toggle-aff-mode'}
                  onClick={() => void handleToggleAffiliateAutoMode()}
                  className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition-colors ${
                    affDraft.approvalMode === 'automatic'
                      ? 'border-[#00E5FF]/60 bg-[#00E5FF]'
                      : 'border-white/15 bg-[#090D16]'
                  }`}
                >
                  <span
                    className={`inline-block h-5 w-5 transform rounded-full transition-transform ${
                      affDraft.approvalMode === 'automatic'
                        ? 'translate-x-6 bg-[#090D16]'
                        : 'translate-x-1 bg-slate-400'
                    }`}
                  />
                </button>
              </div>
            </div>
          </section>

          {/* Commission, Bonus & Terms Configuration */}
          <form
            onSubmit={handleSaveAffiliateConfigForm}
            className="rounded-2xl border border-white/[0.08] bg-[#0E1420] p-5 sm:p-6 space-y-4"
          >
            <h3 className="font-display text-base font-semibold text-white">
              Reward Rates &amp; Program Terms
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1.5">
                  Reward per Referral (USD)
                </label>
                <input
                  type="number"
                  min={0}
                  max={500}
                  step="1"
                  value={affDraft.rewardPerReferralUsd}
                  onChange={(e) =>
                    setAffDraft((prev) => ({
                      ...prev,
                      rewardPerReferralUsd: Number(e.target.value),
                    }))
                  }
                  className="h-10 w-full rounded-xl border border-white/10 bg-[#090D16] px-3 text-xs font-mono text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1.5">
                  Commission Share (%)
                </label>
                <input
                  type="number"
                  min={0}
                  max={80}
                  step="1"
                  value={affDraft.commissionPercent}
                  onChange={(e) =>
                    setAffDraft((prev) => ({
                      ...prev,
                      commissionPercent: Number(e.target.value),
                    }))
                  }
                  className="h-10 w-full rounded-xl border border-white/10 bg-[#090D16] px-3 text-xs font-mono text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1.5">
                  Friend Bonus Days (Pro)
                </label>
                <input
                  type="number"
                  min={0}
                  max={365}
                  step="1"
                  value={affDraft.signupBonusDays}
                  onChange={(e) =>
                    setAffDraft((prev) => ({
                      ...prev,
                      signupBonusDays: Number(e.target.value),
                    }))
                  }
                  className="h-10 w-full rounded-xl border border-white/10 bg-[#090D16] px-3 text-xs font-mono text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1.5">
                  Min Payout Threshold (USD)
                </label>
                <input
                  type="number"
                  min={1}
                  max={1000}
                  step="1"
                  value={affDraft.minPayoutUsd}
                  onChange={(e) =>
                    setAffDraft((prev) => ({
                      ...prev,
                      minPayoutUsd: Number(e.target.value),
                    }))
                  }
                  className="h-10 w-full rounded-xl border border-white/10 bg-[#090D16] px-3 text-xs font-mono text-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">
                Affiliate Program Summary
              </label>
              <textarea
                rows={2}
                maxLength={800}
                value={affDraft.termsSummary}
                onChange={(e) =>
                  setAffDraft((prev) => ({ ...prev, termsSummary: e.target.value }))
                }
                className="w-full rounded-xl border border-white/10 bg-[#090D16] p-3 text-xs text-white"
              />
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={busyKey === 'save-aff-config'}
                className="min-h-[42px] rounded-xl bg-[#00E5FF] px-5 text-xs font-semibold text-[#0A0E17] hover:bg-cyan-300 disabled:opacity-60"
              >
                {busyKey === 'save-aff-config' ? 'Saving...' : 'Save Affiliate Settings'}
              </button>
            </div>
          </form>

          {/* Filter Bar for Queues */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="font-display text-base font-semibold text-white">
              Partner Applications, Referral Verifications &amp; Payouts
            </h3>
            <div className="flex items-center gap-1.5">
              {(['all', 'pending', 'approved', 'rejected'] as const).map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => setAffQueueFilter(status)}
                  className={`min-h-[34px] rounded-lg border px-3 text-xs font-medium capitalize ${
                    affQueueFilter === status
                      ? 'border-[#00E5FF]/50 bg-[#00E5FF]/10 text-[#00E5FF]'
                      : 'border-white/10 bg-[#0E1420] text-slate-400 hover:text-white'
                  }`}
                >
                  {status}
                </button>
              ))}
            </div>
          </div>

          {/* Queue 1: Affiliate Partner Applications */}
          <section className="rounded-2xl border border-white/[0.08] bg-[#0E1420] overflow-hidden">
            <div className="border-b border-white/[0.08] px-5 py-3.5 flex items-center justify-between">
              <span className="text-sm font-semibold text-white">
                Partner Applications ({affiliatePartners.length})
              </span>
              <span className="font-mono text-xs text-amber-300">
                {pendingAffPartnersCount} pending
              </span>
            </div>
            {affiliatePartners.filter((p) => affQueueFilter === 'all' || p.status === affQueueFilter)
              .length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-400">
                No affiliate partners match this filter.
              </div>
            ) : (
              <div className="divide-y divide-white/[0.06]">
                {affiliatePartners
                  .filter((p) => affQueueFilter === 'all' || p.status === affQueueFilter)
                  .map((partner) => (
                    <div key={partner.uid} className="p-4 sm:p-5 space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-white">
                            <span>{partner.displayName}</span>
                            {partner.username && (
                              <span className="font-mono text-xs text-[#00E5FF]">
                                @{partner.username}
                              </span>
                            )}
                            <span className="text-slate-500">·</span>
                            <span className="font-mono text-xs text-[#A78BFA]">
                              Code: {partner.referralCode}
                            </span>
                          </div>
                          <div className="text-xs text-slate-400">
                            {partner.email} · Payout: {partner.payoutMethod}{' '}
                            {partner.payoutAddress ? `(${partner.payoutAddress})` : ''} · Channel:{' '}
                            {partner.promotionChannel || 'Not specified'}
                          </div>
                        </div>
                        <span
                          className={`text-xs font-semibold capitalize shrink-0 ${
                            partner.status === 'approved'
                              ? 'text-[#00E5FF]'
                              : partner.status === 'rejected'
                                ? 'text-rose-300'
                                : 'text-amber-300'
                          }`}
                        >
                          {partner.status} ({partner.approvalType})
                        </span>
                      </div>

                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          value={affAdminNotes[`p_${partner.uid}`] ?? partner.adminNote ?? ''}
                          onChange={(e) =>
                            setAffAdminNotes((prev) => ({
                              ...prev,
                              [`p_${partner.uid}`]: e.target.value,
                            }))
                          }
                          placeholder="Optional admin note..."
                          className="h-9 flex-1 rounded-xl border border-white/10 bg-[#090D16] px-3 text-xs text-white"
                        />
                        <button
                          type="button"
                          disabled={busyKey === `p_${partner.uid}`}
                          onClick={async () => {
                            setBusyKey(`p_${partner.uid}`);
                            try {
                              await onResolveAffiliatePartner(
                                partner.uid,
                                'approved',
                                affAdminNotes[`p_${partner.uid}`] || 'Approved by admin.'
                              );
                              notify(`Approved affiliate partner ${partner.displayName}.`);
                            } finally {
                              setBusyKey(null);
                            }
                          }}
                          className="min-h-[36px] rounded-xl bg-[#00E5FF] px-3.5 text-xs font-semibold text-[#0A0E17] hover:bg-cyan-300"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          disabled={busyKey === `p_${partner.uid}`}
                          onClick={async () => {
                            setBusyKey(`p_${partner.uid}`);
                            try {
                              await onResolveAffiliatePartner(
                                partner.uid,
                                'rejected',
                                affAdminNotes[`p_${partner.uid}`] || 'Application declined.'
                              );
                              notify(`Rejected affiliate partner ${partner.displayName}.`);
                            } finally {
                              setBusyKey(null);
                            }
                          }}
                          className="min-h-[36px] rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 text-xs font-semibold text-rose-200 hover:bg-rose-500/20"
                        >
                          Reject
                        </button>
                      </div>
                    </div>
                  ))}
              </div>
            )}
          </section>

          {/* Queue 2: Individual Referrals */}
          <section className="rounded-2xl border border-white/[0.08] bg-[#0E1420] overflow-hidden">
            <div className="border-b border-white/[0.08] px-5 py-3.5 flex items-center justify-between">
              <span className="text-sm font-semibold text-white">
                Referral Signups ({referrals.length})
              </span>
              <span className="font-mono text-xs text-amber-300">
                {pendingReferralsCount} pending
              </span>
            </div>
            {referrals.filter((r) => affQueueFilter === 'all' || r.status === affQueueFilter)
              .length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-400">
                No referrals match this filter.
              </div>
            ) : (
              <div className="divide-y divide-white/[0.06]">
                {referrals
                  .filter((r) => affQueueFilter === 'all' || r.status === affQueueFilter)
                  .map((ref) => (
                    <div key={ref.id} className="p-4 sm:p-5 space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <div className="text-xs sm:text-sm font-semibold text-white">
                            Invited: {ref.referredEmail}{' '}
                            <span className="font-mono text-[#00E5FF]">
                              (Code: {ref.referrerCode})
                            </span>
                          </div>
                          <div className="text-xs font-mono text-slate-400">
                            Reward: ${ref.rewardUsd.toFixed(2)} · Bonus: +{ref.bonusDays}d Pro · Mode:{' '}
                            {ref.approvalType}
                          </div>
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
                      </div>

                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          value={affAdminNotes[`r_${ref.id}`] ?? ref.adminNote ?? ''}
                          onChange={(e) =>
                            setAffAdminNotes((prev) => ({
                              ...prev,
                              [`r_${ref.id}`]: e.target.value,
                            }))
                          }
                          placeholder="Optional note..."
                          className="h-9 flex-1 rounded-xl border border-white/10 bg-[#090D16] px-3 text-xs text-white"
                        />
                        <button
                          type="button"
                          disabled={busyKey === `r_${ref.id}`}
                          onClick={async () => {
                            setBusyKey(`r_${ref.id}`);
                            try {
                              await onResolveReferral(
                                ref.id,
                                'approved',
                                affAdminNotes[`r_${ref.id}`] || 'Referral verified.'
                              );
                              notify(`Approved referral ${ref.referredEmail}.`);
                            } finally {
                              setBusyKey(null);
                            }
                          }}
                          className="min-h-[36px] rounded-xl bg-[#00E5FF] px-3.5 text-xs font-semibold text-[#0A0E17] hover:bg-cyan-300"
                        >
                          Approve Reward
                        </button>
                        <button
                          type="button"
                          disabled={busyKey === `r_${ref.id}`}
                          onClick={async () => {
                            setBusyKey(`r_${ref.id}`);
                            try {
                              await onResolveReferral(
                                ref.id,
                                'rejected',
                                affAdminNotes[`r_${ref.id}`] || 'Referral rejected.'
                              );
                              notify(`Rejected referral ${ref.referredEmail}.`);
                            } finally {
                              setBusyKey(null);
                            }
                          }}
                          className="min-h-[36px] rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 text-xs font-semibold text-rose-200 hover:bg-rose-500/20"
                        >
                          Reject
                        </button>
                      </div>
                    </div>
                  ))}
              </div>
            )}
          </section>

          {/* Queue 3: Affiliate Payout Requests */}
          <section className="rounded-2xl border border-white/[0.08] bg-[#0E1420] overflow-hidden">
            <div className="border-b border-white/[0.08] px-5 py-3.5 flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-semibold text-white">
                Affiliate Payout Requests ({affiliatePayouts.length})
              </span>
              <div className="flex items-center gap-3">
                <span className="font-mono text-xs text-amber-300">
                  {pendingPayoutsCount} pending
                </span>
                <button
                  type="button"
                  onClick={() => {
                    downloadCsvFile(
                      'zenopass-affiliate-payouts.csv',
                      ['Payout ID', 'Email', 'USD', 'Method', 'Destination', 'Status', 'Admin Note'],
                      affiliatePayouts.map((p) => [
                        p.id,
                        p.userEmail,
                        p.amountUsd.toFixed(2),
                        p.method,
                        p.destination,
                        p.status,
                        p.adminNote,
                      ])
                    );
                    notify(`Exported ${affiliatePayouts.length} affiliate payouts to CSV.`);
                  }}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/10 bg-[#090D16] px-2.5 text-xs font-medium text-slate-200 hover:border-[#00E5FF]/40 hover:text-[#00E5FF]"
                >
                  <Download className="h-3 w-3" />
                  <span>Export CSV</span>
                </button>
              </div>
            </div>
            {affiliatePayouts.filter((p) => affQueueFilter === 'all' || p.status === affQueueFilter)
              .length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-400">
                No payout requests match this filter.
              </div>
            ) : (
              <div className="divide-y divide-white/[0.06]">
                {affiliatePayouts
                  .filter((p) => affQueueFilter === 'all' || p.status === affQueueFilter)
                  .map((payout) => (
                    <div key={payout.id} className="p-4 sm:p-5 space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <div className="text-xs sm:text-sm font-semibold text-white">
                            {payout.userEmail} ·{' '}
                            <span className="font-mono text-[#00E5FF]">
                              ${payout.amountUsd.toFixed(2)}
                            </span>{' '}
                            <span className="capitalize text-slate-300">({payout.method})</span>
                          </div>
                          <div className="text-xs font-mono text-slate-400 break-all">
                            Destination: {payout.destination}
                          </div>
                        </div>
                        <span
                          className={`text-xs font-semibold capitalize shrink-0 ${
                            payout.status === 'approved'
                              ? 'text-[#00E5FF]'
                              : payout.status === 'rejected'
                                ? 'text-rose-300'
                                : 'text-amber-300'
                          }`}
                        >
                          {payout.status}
                        </span>
                      </div>

                      {payout.status === 'pending' && (
                        <div className="flex flex-col sm:flex-row gap-2">
                          <input
                            type="text"
                            value={affAdminNotes[`pay_${payout.id}`] ?? ''}
                            onChange={(e) =>
                              setAffAdminNotes((prev) => ({
                                ...prev,
                                [`pay_${payout.id}`]: e.target.value,
                              }))
                            }
                            placeholder="TXID / transfer confirmation note..."
                            className="h-9 flex-1 rounded-xl border border-white/10 bg-[#090D16] px-3 text-xs text-white"
                          />
                          <button
                            type="button"
                            disabled={busyKey === `pay_${payout.id}`}
                            onClick={async () => {
                              setBusyKey(`pay_${payout.id}`);
                              try {
                                await onResolveAffiliatePayout(
                                  payout.id,
                                  'approved',
                                  affAdminNotes[`pay_${payout.id}`] || 'Payout sent.'
                                );
                                notify(`Marked payout for ${payout.userEmail} as paid.`);
                              } finally {
                                setBusyKey(null);
                              }
                            }}
                            className="min-h-[36px] rounded-xl bg-[#00E5FF] px-3.5 text-xs font-semibold text-[#0A0E17] hover:bg-cyan-300"
                          >
                            Approve Payout
                          </button>
                          <button
                            type="button"
                            disabled={busyKey === `pay_${payout.id}`}
                            onClick={async () => {
                              setBusyKey(`pay_${payout.id}`);
                              try {
                                await onResolveAffiliatePayout(
                                  payout.id,
                                  'rejected',
                                  affAdminNotes[`pay_${payout.id}`] || 'Payout declined.'
                                );
                                notify(`Rejected payout for ${payout.userEmail}.`);
                              } finally {
                                setBusyKey(null);
                              }
                            }}
                            className="min-h-[36px] rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 text-xs font-semibold text-rose-200 hover:bg-rose-500/20"
                          >
                            Reject
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* Sub-tab 2: Issue Queue */}
      {subTab === 'tickets' && (
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {(['all', 'open', 'investigating', 'resolved'] as const).map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => setTicketFilter(status)}
                  className={`min-h-[38px] rounded-lg border px-3 py-1 text-xs font-medium capitalize transition-colors ${
                    ticketFilter === status
                      ? 'border-[#00E5FF]/50 bg-[#00E5FF]/10 text-[#00E5FF]'
                      : 'border-white/10 bg-[#0E1420] text-slate-400 hover:text-white'
                  }`}
                >
                  {status}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 sm:w-52">
                <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search subject or user..."
                  value={ticketSearch}
                  onChange={(e) => setTicketSearch(e.target.value)}
                  className="h-9 w-full rounded-xl border border-white/10 bg-[#0E1420] pl-8 pr-3 text-xs text-white placeholder:text-slate-500"
                />
              </div>

              <select
                aria-label="Filter tickets by severity"
                value={ticketSeverityFilter}
                onChange={(e) => setTicketSeverityFilter(e.target.value as 'all' | IssueSeverity)}
                className="zeno-select h-9 rounded-xl border border-white/10 bg-[#0E1420] px-3 text-xs text-white"
              >
                <option value="all">All Severities</option>
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </select>
            </div>
          </div>

          {filteredReports.length === 0 ? (
            <div className="rounded-2xl border border-white/[0.08] bg-[#0E1420] p-8 text-center text-sm text-slate-400">
              No issue reports match this filter.
            </div>
          ) : (
            <div className="space-y-3">
              {filteredReports.map((report) => {
                const statusVal = draftStatuses[report.id] ?? report.status;
                const responseVal =
                  draftResponses[report.id] !== undefined
                    ? draftResponses[report.id]
                    : report.adminResponse;
                const diagOpen = Boolean(expandedDiagIds[report.id]);

                return (
                  <div
                    key={report.id}
                    className="rounded-2xl border border-white/[0.08] bg-[#0E1420] p-5 space-y-4"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div>
                        <h3 className="text-sm sm:text-base font-semibold text-white">
                          {report.subject}
                        </h3>
                        <div className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-slate-400">
                          <span>{report.userEmail}</span>
                          <span>·</span>
                          <span className="capitalize">{report.category}</span>
                          <span>·</span>
                          <span className="capitalize">Severity: {report.severity}</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <select
                          aria-label={`Status for ${report.subject}`}
                          value={statusVal}
                          onChange={(e) =>
                            setDraftStatuses((prev) => ({
                              ...prev,
                              [report.id]: e.target.value as IssueStatus,
                            }))
                          }
                          className="zeno-select h-9 rounded-lg border border-white/10 bg-[#090D16] px-2.5 text-xs text-white"
                        >
                          <option value="open">Open</option>
                          <option value="investigating">Investigating</option>
                          <option value="resolved">Resolved</option>
                        </select>

                        <button
                          type="button"
                          onClick={() => onDeleteReport(report.id)}
                          aria-label="Delete report"
                          className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-[#090D16] text-slate-400 hover:border-rose-500/40 hover:text-rose-400"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                      {report.description}
                    </p>

                    {(report.serverCode || report.protocol || report.detectedIp) && (
                      <div className="rounded-xl border border-white/[0.07] bg-[#090D16]/70 overflow-hidden">
                        <button
                          type="button"
                          aria-expanded={diagOpen}
                          onClick={() =>
                            setExpandedDiagIds((prev) => ({
                              ...prev,
                              [report.id]: !diagOpen,
                            }))
                          }
                          className="flex w-full min-h-[38px] items-center justify-between px-3.5 py-2 text-xs text-slate-300 hover:text-white"
                        >
                          <span>Attached Tunnel Diagnostics</span>
                          {diagOpen ? (
                            <ChevronUp className="h-4 w-4 text-slate-400" />
                          ) : (
                            <ChevronDown className="h-4 w-4 text-slate-400" />
                          )}
                        </button>
                        {diagOpen && (
                          <div className="border-t border-white/[0.06] px-3.5 py-2.5 font-mono text-xs text-slate-400 flex flex-wrap gap-x-4 gap-y-1">
                            <span>Node: {report.serverCode || 'N/A'}</span>
                            <span>Protocol: {report.protocol || 'N/A'}</span>
                            <span>Client IP: {report.detectedIp || 'Hidden'}</span>
                          </div>
                        )}
                      </div>
                    )}

                    <div className="flex flex-col sm:flex-row gap-3">
                      <input
                        type="text"
                        value={responseVal}
                        onChange={(e) =>
                          setDraftResponses((prev) => ({
                            ...prev,
                            [report.id]: e.target.value,
                          }))
                        }
                        placeholder="Write an official admin resolution note..."
                        className="h-10 flex-1 rounded-xl border border-white/10 bg-[#090D16] px-3.5 text-xs text-white placeholder:text-slate-500 focus:border-[#00E5FF]/60 focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={busyKey === report.id}
                        onClick={() => handleSaveReport(report)}
                        className="min-h-[40px] rounded-xl bg-[#00E5FF] px-4 py-2 text-xs font-semibold text-[#0A0E17] hover:bg-cyan-300 disabled:opacity-60 whitespace-nowrap shrink-0"
                      >
                        {busyKey === report.id ? 'Saving...' : 'Save Update'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Sub-tab 3: Server Fleet Management */}
      {subTab === 'servers' && (
        <section className="space-y-5">
          {/* Arrow-Sign Collapsible Add Country Node Form */}
          <div className="rounded-2xl border border-white/[0.08] bg-[#0E1420] overflow-hidden">
            <button
              type="button"
              aria-expanded={addNodeOpen}
              onClick={() => setAddNodeOpen((v) => !v)}
              className="flex w-full min-h-[52px] items-center justify-between px-5 py-3.5 text-left hover:bg-white/[0.02]"
            >
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <Plus className="h-4 w-4 text-[#00E5FF]" />
                <span>Provision New Global Country Node (Free or Paid)</span>
              </div>
              {addNodeOpen ? (
                <ChevronUp className="h-4 w-4 text-slate-400 shrink-0" />
              ) : (
                <ChevronDown className="h-4 w-4 text-slate-400 shrink-0" />
              )}
            </button>

            {addNodeOpen && (
              <form
                onSubmit={handleAddServer}
                className="border-t border-white/[0.08] p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-3"
              >
                <input
                  type="text"
                  required
                  placeholder="Country (e.g. Norway)"
                  value={newCountry}
                  onChange={(e) => setNewCountry(e.target.value)}
                  className="h-10 rounded-xl border border-white/10 bg-[#090D16] px-3 text-xs text-white"
                />
                <input
                  type="text"
                  required
                  placeholder="City (e.g. Oslo)"
                  value={newCity}
                  onChange={(e) => setNewCity(e.target.value)}
                  className="h-10 rounded-xl border border-white/10 bg-[#090D16] px-3 text-xs text-white"
                />
                <input
                  type="text"
                  required
                  placeholder="Code (NO-OSL)"
                  value={newRegionCode}
                  onChange={(e) => setNewRegionCode(e.target.value)}
                  className="h-10 rounded-xl border border-white/10 bg-[#090D16] px-3 text-xs font-mono text-white"
                />
                <select
                  value={newContinent}
                  onChange={(e) => setNewContinent(e.target.value as ServerContinent)}
                  className="zeno-select h-10 rounded-xl border border-white/10 bg-[#090D16] px-2.5 text-xs text-white"
                >
                  {CONTINENTS.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  required
                  placeholder="Exit IP (185.x.x.x)"
                  value={newIp}
                  onChange={(e) => setNewIp(e.target.value)}
                  className="h-10 rounded-xl border border-white/10 bg-[#090D16] px-3 text-xs font-mono text-white"
                />
                <div className="flex gap-2">
                  <input
                    type="text"
                    maxLength={4}
                    placeholder="Flag"
                    value={newFlag}
                    onChange={(e) => setNewFlag(e.target.value)}
                    className="h-10 w-12 rounded-xl border border-white/10 bg-[#090D16] px-1 text-center text-sm text-white"
                  />
                  <select
                    value={newTier}
                    onChange={(e) => setNewTier(e.target.value as 'free' | 'pro')}
                    className="zeno-select h-10 flex-1 rounded-xl border border-white/10 bg-[#090D16] px-2 text-xs text-white"
                  >
                    <option value="free">Free</option>
                    <option value="pro">Pro</option>
                  </select>
                </div>
                <button
                  type="submit"
                  disabled={busyKey === 'add-server'}
                  className="min-h-[40px] rounded-xl bg-[#00E5FF] px-4 text-xs font-semibold text-[#0A0E17] hover:bg-cyan-300"
                >
                  Add Node
                </button>
              </form>
            )}
          </div>

          {/* Search & Dropdown Filters for Fleet */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                placeholder="Search country, city, IP..."
                value={serverSearch}
                onChange={(e) => setServerSearch(e.target.value)}
                className="h-10 w-full rounded-xl border border-white/10 bg-[#0E1420] pl-8 pr-3 text-xs text-white placeholder:text-slate-500"
              />
            </div>

            <select
              aria-label="Filter servers by continent"
              value={serverContinentFilter}
              onChange={(e) => setServerContinentFilter(e.target.value as 'all' | ServerContinent)}
              className="zeno-select h-10 rounded-xl border border-white/10 bg-[#0E1420] px-3 text-xs text-white"
            >
              <option value="all">All Continents</option>
              {CONTINENTS.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter servers by tier"
              value={serverTierFilter}
              onChange={(e) => setServerTierFilter(e.target.value as 'all' | 'free' | 'pro')}
              className="zeno-select h-10 rounded-xl border border-white/10 bg-[#0E1420] px-3 text-xs text-white"
            >
              <option value="all">All Tiers (Free &amp; Pro)</option>
              <option value="free">Free VPN Nodes</option>
              <option value="pro">Paid Pro Nodes</option>
            </select>

            <select
              aria-label="Filter servers by status"
              value={serverStatusFilter}
              onChange={(e) =>
                setServerStatusFilter(e.target.value as 'all' | 'online' | 'maintenance')
              }
              className="zeno-select h-10 rounded-xl border border-white/10 bg-[#0E1420] px-3 text-xs text-white"
            >
              <option value="all">All Statuses</option>
              <option value="online">Online Only</option>
              <option value="maintenance">Maintenance Only</option>
            </select>
          </div>

          {/* Mobile Server Cards */}
          <div className="md:hidden space-y-3">
            {filteredServers.map((server) => (
              <div
                key={server.id}
                className="rounded-2xl border border-white/[0.08] bg-[#0E1420] p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-medium text-sm text-white truncate">
                      <span className="mr-1.5">{server.flag}</span>
                      {server.country} — {server.city}
                    </div>
                    <div className="mt-0.5 text-xs font-mono text-slate-400">
                      {server.regionCode} · {server.maskedIp} · {server.pingMs} ms
                    </div>
                  </div>
                  <ActionMenu
                    ariaLabel={`Actions for ${server.city}`}
                    items={[
                      {
                        id: 'tier',
                        label: `Switch to ${server.tier === 'pro' ? 'Free VPN' : 'Paid Pro'}`,
                        onSelect: () =>
                          void onUpsertServer({
                            ...server,
                            tier: server.tier === 'pro' ? 'free' : 'pro',
                          }),
                      },
                      {
                        id: 'status',
                        label: `Set ${server.status === 'online' ? 'Maintenance' : 'Online'}`,
                        onSelect: () =>
                          void onUpsertServer({
                            ...server,
                            status: server.status === 'online' ? 'maintenance' : 'online',
                          }),
                      },
                      {
                        id: 'copy-ip',
                        label: 'Copy Exit IP',
                        icon: <Copy className="h-3.5 w-3.5" />,
                        onSelect: () => {
                          void navigator.clipboard?.writeText(server.maskedIp);
                          notify(`Copied ${server.maskedIp}`);
                        },
                      },
                      {
                        id: 'delete',
                        label: 'Delete Node',
                        icon: <Trash2 className="h-3.5 w-3.5" />,
                        danger: true,
                        onSelect: () => void onDeleteServer(server.id),
                      },
                    ]}
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() =>
                      onUpsertServer({
                        ...server,
                        tier: server.tier === 'pro' ? 'free' : 'pro',
                      })
                    }
                    className={`min-h-[36px] rounded-lg border px-3 text-xs font-medium ${
                      server.tier === 'free'
                        ? 'border-[#00E5FF]/35 bg-[#00E5FF]/10 text-[#00E5FF]'
                        : 'border-[#7C3AED]/40 bg-[#7C3AED]/15 text-[#C4B5FD]'
                    }`}
                  >
                    {server.tier === 'free' ? 'Free VPN' : 'Paid Pro'}
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      onUpsertServer({
                        ...server,
                        status: server.status === 'online' ? 'maintenance' : 'online',
                      })
                    }
                    className={`min-h-[36px] rounded-lg border px-3 text-xs capitalize ${
                      server.status === 'online'
                        ? 'border-[#00E5FF]/35 bg-[#00E5FF]/10 text-[#00E5FF]'
                        : 'border-amber-400/35 bg-amber-400/10 text-amber-300'
                    }`}
                  >
                    {server.status}
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Desktop Server Table */}
          <div className="hidden md:block rounded-2xl border border-white/[0.08] bg-[#0E1420] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-white/[0.08] text-slate-400">
                  <tr>
                    <th className="px-5 py-3 font-medium">Node</th>
                    <th className="px-4 py-3 font-medium">Continent</th>
                    <th className="px-4 py-3 font-medium">Exit IP</th>
                    <th className="px-4 py-3 font-medium text-right">Ping / Load</th>
                    <th className="px-4 py-3 font-medium">Access</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-5 py-3 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {filteredServers.map((server) => (
                    <tr key={server.id} className="hover:bg-white/[0.02]">
                      <td className="px-5 py-3.5 text-white font-medium">
                        <span className="mr-2">{server.flag}</span>
                        {server.country} — {server.city}{' '}
                        <span className="font-mono text-slate-400 ml-1">{server.regionCode}</span>
                      </td>
                      <td className="px-4 py-3.5 text-slate-400">
                        <span className="inline-flex items-center gap-1">
                          <Globe className="h-3 w-3 text-slate-500" />
                          <span>{server.continent || 'Europe'}</span>
                        </span>
                      </td>
                      <td className="px-4 py-3.5 font-mono text-slate-300">{server.maskedIp}</td>
                      <td className="px-4 py-3.5 text-right font-mono tabular-nums text-slate-300">
                        {server.pingMs} ms · {server.loadPercent}%
                      </td>
                      <td className="px-4 py-3.5">
                        <button
                          type="button"
                          onClick={() =>
                            onUpsertServer({
                              ...server,
                              tier: server.tier === 'pro' ? 'free' : 'pro',
                            })
                          }
                          className={`rounded-lg border px-2.5 py-1 text-xs capitalize ${
                            server.tier === 'free'
                              ? 'border-[#00E5FF]/35 bg-[#00E5FF]/10 text-[#00E5FF]'
                              : 'border-[#7C3AED]/40 bg-[#7C3AED]/15 text-[#C4B5FD]'
                          }`}
                        >
                          {server.tier === 'free' ? 'Free VPN' : 'Paid Pro'}
                        </button>
                      </td>
                      <td className="px-4 py-3.5">
                        <button
                          type="button"
                          onClick={() =>
                            onUpsertServer({
                              ...server,
                              status: server.status === 'online' ? 'maintenance' : 'online',
                            })
                          }
                          className={`rounded-lg border px-2.5 py-1 text-xs capitalize ${
                            server.status === 'online'
                              ? 'border-[#00E5FF]/35 bg-[#00E5FF]/10 text-[#00E5FF]'
                              : 'border-amber-400/35 bg-amber-400/10 text-amber-300'
                          }`}
                        >
                          {server.status}
                        </button>
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <div className="inline-flex items-center gap-1">
                          <ActionMenu
                            ariaLabel={`Actions for ${server.city}`}
                            items={[
                              {
                                id: 'copy-ip',
                                label: 'Copy Exit IP',
                                icon: <Copy className="h-3.5 w-3.5" />,
                                onSelect: () => {
                                  void navigator.clipboard?.writeText(server.maskedIp);
                                  notify(`Copied ${server.maskedIp}`);
                                },
                              },
                              {
                                id: 'delete-node',
                                label: 'Delete Node',
                                icon: <Trash2 className="h-3.5 w-3.5" />,
                                danger: true,
                                onSelect: () => void onDeleteServer(server.id),
                              },
                            ]}
                          />
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      {/* Sub-tab 4: Users & RBAC */}
      {subTab === 'users' && (
        <section className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                placeholder="Search name or email..."
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                className="h-10 w-full rounded-xl border border-white/10 bg-[#0E1420] pl-8 pr-3 text-xs text-white placeholder:text-slate-500"
              />
            </div>

            <select
              aria-label="Filter users by plan"
              value={userPlanFilter}
              onChange={(e) => setUserPlanFilter(e.target.value as 'all' | AccountPlan)}
              className="zeno-select h-10 rounded-xl border border-white/10 bg-[#0E1420] px-3 text-xs text-white"
            >
              <option value="all">All Plans (Free &amp; Pro)</option>
              <option value="freemium">Freemium Only</option>
              <option value="pro">ZenoPass Pro Only</option>
            </select>

            <select
              aria-label="Filter users by status"
              value={userStatusFilter}
              onChange={(e) =>
                setUserStatusFilter(e.target.value as 'all' | 'active' | 'suspended')
              }
              className="zeno-select h-10 rounded-xl border border-white/10 bg-[#0E1420] px-3 text-xs text-white"
            >
              <option value="all">All Account Statuses</option>
              <option value="active">Active Only</option>
              <option value="suspended">Suspended Only</option>
            </select>

            <button
              type="button"
              onClick={() => {
                downloadCsvFile(
                  'zenopass-users.csv',
                  ['UID', 'Display Name', 'Username', 'Email', 'Plan', 'Status', 'Protocol', 'Language'],
                  filteredUsers.map((u) => [
                    u.uid,
                    u.displayName,
                    u.username ? `@${u.username}` : '',
                    u.email,
                    u.plan,
                    u.accountStatus,
                    u.preferredProtocol,
                    u.language,
                  ])
                );
                notify(`Exported ${filteredUsers.length} users to CSV.`);
              }}
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-[#0E1420] px-3 text-xs font-medium text-slate-200 hover:border-[#00E5FF]/40 hover:text-[#00E5FF]"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export Users CSV</span>
            </button>
          </div>

          {filteredUsers.length === 0 ? (
            <div className="rounded-2xl border border-white/[0.08] bg-[#0E1420] p-8 text-center text-sm text-slate-400">
              No registered user profiles match this filter.
            </div>
          ) : (
            <>
              {/* Mobile User Cards */}
              <div className="md:hidden space-y-3">
                {filteredUsers.map((u) => {
                  const isBootstrappedAdmin = u.email === BOOTSTRAP_ADMIN_EMAIL;
                  const hasAdminDoc = adminRoles.some((r) => r.uid === u.uid);
                  const isUserAdmin = isBootstrappedAdmin || hasAdminDoc;

                  return (
                    <div
                      key={u.uid}
                      className="rounded-2xl border border-white/[0.08] bg-[#0E1420] p-4 space-y-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5 text-sm font-semibold text-white">
                            <span className="truncate">{u.displayName}</span>
                            {u.username && (
                              <span className="font-mono text-xs text-[#00E5FF]">@{u.username}</span>
                            )}
                          </div>
                          <div className="text-xs text-slate-400 break-all">{u.email}</div>
                          <div className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-[#A78BFA]">
                            <Shield className="h-3 w-3" />
                            <span>
                              {isBootstrappedAdmin
                                ? 'Primary Owner'
                                : isUserAdmin
                                  ? 'Admin'
                                  : 'Member'}
                            </span>
                          </div>
                        </div>

                        <ActionMenu
                          ariaLabel={`Manage ${u.email}`}
                          items={[
                            {
                              id: 'plan',
                              label: `Switch to ${u.plan === 'pro' ? 'Freemium' : 'Pro'}`,
                              onSelect: () =>
                                void onUpdateUser(u.uid, {
                                  plan: u.plan === 'pro' ? 'freemium' : 'pro',
                                  accountStatus: u.accountStatus,
                                }),
                            },
                            ...(u.uid !== currentUserUid
                              ? [
                                  {
                                    id: 'status',
                                    label:
                                      u.accountStatus === 'active'
                                        ? 'Suspend Account'
                                        : 'Activate Account',
                                    onSelect: () =>
                                      void onUpdateUser(u.uid, {
                                        plan: u.plan,
                                        accountStatus:
                                          u.accountStatus === 'active' ? 'suspended' : 'active',
                                      }),
                                  },
                                ]
                              : []),
                            ...(!isBootstrappedAdmin
                              ? [
                                  {
                                    id: 'rbac',
                                    label: hasAdminDoc ? 'Revoke Admin' : 'Make Admin',
                                    onSelect: () =>
                                      hasAdminDoc
                                        ? void onRevokeAdmin(u.uid)
                                        : void onGrantAdmin(u.uid, u.email),
                                  },
                                ]
                              : []),
                          ]}
                        />
                      </div>

                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateUser(u.uid, {
                              plan: u.plan === 'pro' ? 'freemium' : 'pro',
                              accountStatus: u.accountStatus,
                            })
                          }
                          className={`min-h-[36px] rounded-lg border px-3 text-xs capitalize ${
                            u.plan === 'pro'
                              ? 'border-[#00E5FF]/40 bg-[#00E5FF]/10 text-[#00E5FF]'
                              : 'border-white/10 bg-[#090D16] text-slate-300'
                          }`}
                        >
                          {u.plan}
                        </button>
                        <button
                          type="button"
                          disabled={u.uid === currentUserUid}
                          onClick={() =>
                            onUpdateUser(u.uid, {
                              plan: u.plan,
                              accountStatus: u.accountStatus === 'active' ? 'suspended' : 'active',
                            })
                          }
                          className={`min-h-[36px] rounded-lg border px-3 text-xs capitalize disabled:opacity-60 ${
                            u.accountStatus === 'active'
                              ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
                              : 'border-rose-500/35 bg-rose-500/10 text-rose-300'
                          }`}
                        >
                          {u.accountStatus}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop Users Table */}
              <div className="hidden md:block rounded-2xl border border-white/[0.08] bg-[#0E1420] overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-white/[0.08] text-slate-400">
                      <tr>
                        <th className="px-5 py-3 font-medium">User</th>
                        <th className="px-4 py-3 font-medium">Plan</th>
                        <th className="px-4 py-3 font-medium">Status</th>
                        <th className="px-4 py-3 font-medium">Role</th>
                        <th className="px-5 py-3 font-medium text-right">Admin Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.06]">
                      {filteredUsers.map((u) => {
                        const isBootstrappedAdmin = u.email === BOOTSTRAP_ADMIN_EMAIL;
                        const hasAdminDoc = adminRoles.some((r) => r.uid === u.uid);
                        const isUserAdmin = isBootstrappedAdmin || hasAdminDoc;

                        return (
                          <tr key={u.uid} className="hover:bg-white/[0.02]">
                            <td className="px-5 py-3.5">
                              <div className="flex items-center gap-2 font-medium text-white">
                                <span>{u.displayName}</span>
                                {u.username && (
                                  <span className="font-mono text-[11px] text-[#00E5FF]">
                                    @{u.username}
                                  </span>
                                )}
                              </div>
                              <div className="text-slate-400">{u.email}</div>
                            </td>
                            <td className="px-4 py-3.5">
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateUser(u.uid, {
                                    plan: u.plan === 'pro' ? 'freemium' : 'pro',
                                    accountStatus: u.accountStatus,
                                  })
                                }
                                className={`rounded-lg border px-2.5 py-1 capitalize ${
                                  u.plan === 'pro'
                                    ? 'border-[#00E5FF]/40 bg-[#00E5FF]/10 text-[#00E5FF]'
                                    : 'border-white/10 bg-[#090D16] text-slate-300'
                                }`}
                              >
                                {u.plan}
                              </button>
                            </td>
                            <td className="px-4 py-3.5">
                              <button
                                type="button"
                                disabled={u.uid === currentUserUid}
                                onClick={() =>
                                  onUpdateUser(u.uid, {
                                    plan: u.plan,
                                    accountStatus:
                                      u.accountStatus === 'active' ? 'suspended' : 'active',
                                  })
                                }
                                className={`rounded-lg border px-2.5 py-1 capitalize disabled:opacity-60 ${
                                  u.accountStatus === 'active'
                                    ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
                                    : 'border-rose-500/35 bg-rose-500/10 text-rose-300'
                                }`}
                              >
                                {u.accountStatus}
                              </button>
                            </td>
                            <td className="px-4 py-3.5">
                              <span
                                className={`inline-flex items-center gap-1 font-medium ${
                                  isUserAdmin ? 'text-[#A78BFA]' : 'text-slate-400'
                                }`}
                              >
                                <Shield className="h-3.5 w-3.5" />
                                <span>{isUserAdmin ? 'Admin' : 'Member'}</span>
                              </span>
                            </td>
                            <td className="px-5 py-3.5 text-right">
                              {isBootstrappedAdmin ? (
                                <span className="text-slate-500">Primary Owner</span>
                              ) : hasAdminDoc ? (
                                <button
                                  type="button"
                                  onClick={() => onRevokeAdmin(u.uid)}
                                  className="rounded-lg border border-white/10 px-2.5 py-1 text-slate-300 hover:border-rose-500/40 hover:text-rose-300"
                                >
                                  Revoke Admin
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => onGrantAdmin(u.uid, u.email)}
                                  className="rounded-lg border border-[#7C3AED]/40 bg-[#7C3AED]/15 px-2.5 py-1 text-[#C4B5FD] hover:bg-[#7C3AED]/25"
                                >
                                  Make Admin
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </section>
      )}

      {/* Sub-tab: Broadcast Notifications & Immutable Admin Audit Trail */}
      {subTab === 'audit' && (
        <div className="space-y-6">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!broadcastTitle.trim() || !broadcastMessage.trim()) return;
              setBusyKey('broadcast-notify');
              try {
                if (broadcastTarget === 'all') {
                  const targets = users.slice(0, 60);
                  await Promise.all(
                    targets.map((u) =>
                      onSendUserNotification({
                        userId: u.uid,
                        title: broadcastTitle.trim(),
                        message: broadcastMessage.trim(),
                        kind: broadcastKind,
                      })
                    )
                  );
                  notify(`Broadcast notification sent to ${targets.length} user(s).`);
                } else {
                  await onSendUserNotification({
                    userId: broadcastTarget,
                    title: broadcastTitle.trim(),
                    message: broadcastMessage.trim(),
                    kind: broadcastKind,
                  });
                  notify('Notification delivered to selected user.');
                }
                setBroadcastTitle('');
                setBroadcastMessage('');
              } finally {
                setBusyKey(null);
              }
            }}
            className="rounded-2xl border border-white/[0.08] bg-[#0E1420] p-5 sm:p-6 space-y-4"
          >
            <div className="flex items-center gap-2.5">
              <Bell className="h-4 w-4 text-[#00E5FF]" />
              <div>
                <h3 className="font-display text-base font-semibold text-white">
                  Send In-App User Notification
                </h3>
                <p className="text-xs text-slate-400">
                  Deliver real-time alerts to a specific user or broadcast to all verified members.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-400 mb-1.5">Recipient</label>
                <select
                  value={broadcastTarget}
                  onChange={(e) => setBroadcastTarget(e.target.value)}
                  className="zeno-select h-10 w-full rounded-xl border border-white/10 bg-[#090D16] px-3 text-xs text-white"
                >
                  <option value="all">All Verified Users ({users.length})</option>
                  {users.map((u) => (
                    <option key={u.uid} value={u.uid}>
                      {u.displayName} ({u.email})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1.5">Category</label>
                <select
                  value={broadcastKind}
                  onChange={(e) => setBroadcastKind(e.target.value as NotificationKind)}
                  className="zeno-select h-10 w-full rounded-xl border border-white/10 bg-[#090D16] px-3 text-xs text-white"
                >
                  <option value="system">System Announcement</option>
                  <option value="security">Security / Node Notice</option>
                  <option value="payment">Billing &amp; Promo</option>
                  <option value="support">Support Update</option>
                  <option value="affiliate">Affiliate Reward</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1.5">Title</label>
              <input
                type="text"
                required
                maxLength={100}
                value={broadcastTitle}
                onChange={(e) => setBroadcastTitle(e.target.value)}
                placeholder="e.g., New 10 Gbps Singapore WireGuard Node Live"
                className="h-10 w-full rounded-xl border border-white/10 bg-[#090D16] px-3 text-xs text-white"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1.5">Message</label>
              <textarea
                required
                rows={2}
                maxLength={400}
                value={broadcastMessage}
                onChange={(e) => setBroadcastMessage(e.target.value)}
                placeholder="Write a clear, helpful message for members..."
                className="w-full rounded-xl border border-white/10 bg-[#090D16] p-3 text-xs text-white"
              />
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={busyKey === 'broadcast-notify'}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#00E5FF] px-4 text-xs font-semibold text-[#0A0E17] hover:bg-cyan-300 disabled:opacity-60"
              >
                <Send className="h-3.5 w-3.5" />
                <span>{busyKey === 'broadcast-notify' ? 'Sending...' : 'Send Notification'}</span>
              </button>
            </div>
          </form>

          {/* Immutable Admin Audit Trail */}
          <section className="rounded-2xl border border-white/[0.08] bg-[#0E1420] overflow-hidden">
            <div className="border-b border-white/[0.08] px-5 py-4 flex items-center justify-between">
              <div>
                <h3 className="font-display text-base font-semibold text-white">
                  Immutable Admin Audit Log
                </h3>
                <p className="text-xs text-slate-400">
                  Append-only security record of payment approvals, RBAC updates, coupon changes, and broadcasts.
                </p>
              </div>
              <span className="font-mono text-xs text-slate-400">{auditLogs.length} events</span>
            </div>

            {auditLogs.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400">
                No admin actions logged yet. Administrative changes appear here automatically.
              </div>
            ) : (
              <div className="divide-y divide-white/[0.06]">
                {auditLogs.slice(0, 60).map((log) => (
                  <div key={log.id} className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 font-medium text-white">
                        <span className="font-mono text-[#00E5FF]">{log.action}</span>
                        <span className="text-slate-500">·</span>
                        <span className="font-mono text-slate-400">
                          {log.targetType}:{log.targetId}
                        </span>
                      </div>
                      <div className="mt-0.5 text-slate-300">{log.summary}</div>
                    </div>
                    <div className="text-[11px] font-mono text-slate-500 shrink-0">
                      {log.adminEmail}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
};
