import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  getRedirectResult,
  isSignInWithEmailLink,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailLink,
  signOut,
  updateProfile,
  User,
} from 'firebase/auth';
import {
  Bell,
  ChevronRight,
  CreditCard,
  Fingerprint,
  Gauge,
  Gift,
  Globe,
  HelpCircle,
  Languages,
  LifeBuoy,
  Lock,
  LogIn,
  Menu,
  Power,
  RefreshCw,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Terminal,
  Tv,
  User as UserIcon,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { AccountDevicesScreen } from './components/AccountDevicesScreen';
import { ActionMenu } from './components/ActionMenu';
import { AdminPanelScreen } from './components/AdminPanelScreen';
import { AffiliateScreen } from './components/AffiliateScreen';
import { AppsPlatformsScreen } from './components/AppsPlatformsScreen';
import { AuthModal } from './components/AuthModal';
import { ConnectScreen } from './components/ConnectScreen';
import { IpDetailsScreen } from './components/IpDetailsScreen';
import { LegalModal } from './components/LegalModal';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { PlansScreen } from './components/PlansScreen';
import { QuickFindModal } from './components/QuickFindModal';
import { QuickHelpModal } from './components/QuickHelpModal';
import { SecurityScreen } from './components/SecurityScreen';
import { ServersScreen } from './components/ServersScreen';
import { SpeedCheckScreen } from './components/SpeedCheckScreen';
import { SupportScreen } from './components/SupportScreen';
import { ZenoEmblem } from './components/ZenoEmblem';
import { getTranslations } from './data/i18n';
import {
  DEFAULT_AFFILIATE_CONFIG,
  DEFAULT_PAYMENT_CONFIG,
  DEFAULT_SECURITY_SETTINGS,
  INITIAL_SERVERS,
  LANGUAGE_OPTIONS,
} from './data/mockVpnData';
import { auth } from './firebase';
import {
  adminResolveAffiliatePartner,
  adminResolveAffiliatePayout,
  adminResolvePaymentRequest,
  adminResolveReferral,
  adminUpdateIssueReport,
  adminUpdateUser,
  applyOrJoinAffiliateProgram,
  checkIsAdminUser,
  claimReferralInvite,
  claimUsername,
  createAffiliatePayout,
  createIssueReport,
  createPaymentRequest,
  createUserNotification,
  deleteIssueReport,
  deletePromoCoupon,
  deleteServerById,
  deleteUserDevice,
  deleteUserNotification,
  EMAIL_LINK_STORAGE_KEY,
  ensureUserProfile,
  grantAdminRole,
  markAllNotificationsRead,
  markNotificationRead,
  profileToSecuritySettings,
  recordAdminAuditLog,
  recordPendingReferralOnAuth,
  registerUserDevice,
  revokeAdminRole,
  saveAffiliateConfig,
  savePaymentConfig,
  savePendingReferralCode,
  saveSpeedLog,
  seedDefaultServers,
  subscribeAdminAuditLogs,
  subscribeAdminRoles,
  subscribeAffiliateConfig,
  subscribeAllAffiliatePartners,
  subscribeAllAffiliatePayouts,
  subscribeAllIssueReports,
  subscribeAllPaymentRequests,
  subscribeAllPromoCoupons,
  subscribeAllReferrals,
  subscribeAllUsers,
  subscribeMyAffiliatePartner,
  subscribeMyAffiliatePayouts,
  subscribeMyDevices,
  subscribeMyInboundReferral,
  subscribeMyIssueReports,
  subscribeMyNotifications,
  subscribeMyPaymentRequests,
  subscribeMyReferrals,
  subscribeMySpeedLogs,
  subscribePaymentConfig,
  subscribeServers,
  updateMyAffiliatePartnerPrefs,
  updateUserDevice,
  updateUserProfileFields,
  upsertPromoCoupon,
  upsertServer,
} from './services/vpnDataService';
import {
  AccountPlan,
  AdminAuditLogRecord,
  AdminRoleRecord,
  AffiliateConfig,
  AffiliatePartnerRecord,
  AffiliatePayoutRecord,
  BillingCycle,
  ConnectionPreset,
  ConnectionState,
  DnsCheckResult,
  IssueReportRecord,
  LegalDocType,
  NavTab,
  PaymentConfig,
  PaymentRequestRecord,
  PromoCouponRecord,
  RealIpInfo,
  ReferralRecord,
  SecuritySettings,
  SpeedLogRecord,
  SpeedSnapshot,
  SupportedLanguage,
  UserDeviceRecord,
  UserNotificationRecord,
  UserProfileRecord,
  VpnProtocol,
  VpnServer,
  VpnTransportMode,
} from './types/vpn';
import {
  detectLocalContinentHint,
  detectPreferredLanguage,
  savePreferredLanguage,
} from './utils/geoRegion';

const INITIAL_HISTORY = Array.from({ length: 18 }, () => 0);

function readStoredTuning(): {
  mtuSize: number;
  keepaliveSeconds: number;
  lanBypass: boolean;
  dohEnabled: boolean;
  vpnTransportMode: VpnTransportMode;
} {
  try {
    const raw = localStorage.getItem('zenopass_tuning');
    if (raw) {
      const parsed = JSON.parse(raw) as {
        mtuSize?: number;
        keepaliveSeconds?: number;
        lanBypass?: boolean;
        dohEnabled?: boolean;
        vpnTransportMode?: VpnTransportMode;
      };
      return {
        mtuSize:
          typeof parsed.mtuSize === 'number' && parsed.mtuSize >= 1280 && parsed.mtuSize <= 1500
            ? parsed.mtuSize
            : 1420,
        keepaliveSeconds:
          typeof parsed.keepaliveSeconds === 'number' &&
          parsed.keepaliveSeconds >= 10 &&
          parsed.keepaliveSeconds <= 60
            ? parsed.keepaliveSeconds
            : 25,
        lanBypass: typeof parsed.lanBypass === 'boolean' ? parsed.lanBypass : true,
        dohEnabled: typeof parsed.dohEnabled === 'boolean' ? parsed.dohEnabled : true,
        vpnTransportMode:
          parsed.vpnTransportMode === 'udp-51820' || parsed.vpnTransportMode === 'tcp-443'
            ? parsed.vpnTransportMode
            : 'auto',
      };
    }
  } catch {
    // ignore storage fallback
  }
  return {
    mtuSize: 1420,
    keepaliveSeconds: 25,
    lanBypass: true,
    dohEnabled: true,
    vpnTransportMode: 'auto',
  };
}

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('connect');
  const [connectionState, setConnectionState] = useState<ConnectionState>('disconnected');
  const [connectingStep, setConnectingStep] = useState<string>('Preparing encrypted handshake...');
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);

  const [servers, setServers] = useState<VpnServer[]>(INITIAL_SERVERS);
  const [selectedServerId, setSelectedServerId] = useState<string>('de-fra');
  const [favoriteIds, setFavoriteIds] = useState<string[]>(['de-fra', 'us-nyc', 'sg-sin']);
  const [isRefreshingPing, setIsRefreshingPing] = useState<boolean>(false);

  const [serverDrawerOpen, setServerDrawerOpen] = useState<boolean>(false);
  const [slideMenuOpen, setSlideMenuOpen] = useState<boolean>(false);
  const [mobileMoreOpen, setMobileMoreOpen] = useState<boolean>(false);
  const [quickFindOpen, setQuickFindOpen] = useState<boolean>(false);
  const [quickHelpOpen, setQuickHelpOpen] = useState<boolean>(false);

  const [easyMode, setEasyMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem('zenopass_easy_mode') !== 'false';
    } catch {
      return true;
    }
  });
  const [quickStartDismissed, setQuickStartDismissed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('zenopass_quickstart_hidden') === 'true';
    } catch {
      return false;
    }
  });

  const [securitySettings, setSecuritySettings] = useState<SecuritySettings>(() => ({
    ...DEFAULT_SECURITY_SETTINGS,
    language: detectPreferredLanguage(),
  }));
  const [activePreset, setActivePreset] = useState<ConnectionPreset>('balanced');
  const initialTuning = useMemo(() => readStoredTuning(), []);
  const [mtuSize, setMtuSize] = useState<number>(initialTuning.mtuSize);
  const [keepaliveSeconds, setKeepaliveSeconds] = useState<number>(
    initialTuning.keepaliveSeconds
  );
  const [lanBypass, setLanBypass] = useState<boolean>(initialTuning.lanBypass);
  const [dohEnabled, setDohEnabled] = useState<boolean>(initialTuning.dohEnabled);
  const [vpnTransportMode, setVpnTransportMode] = useState<VpnTransportMode>(
    initialTuning.vpnTransportMode
  );

  const [currentPlan, setCurrentPlan] = useState<AccountPlan>('freemium');
  const [connectionAccessTier, setConnectionAccessTier] = useState<'free' | 'pro'>('free');
  const [billingCycle, setBillingCycle] = useState<BillingCycle>('yearly');
  const [legalModalDoc, setLegalModalDoc] = useState<LegalDocType>(null);
  const [upgradePromptTrigger, setUpgradePromptTrigger] = useState<number>(0);
  const [proGateNotice, setProGateNotice] = useState<string | null>(null);

  const [realIpInfo, setRealIpInfo] = useState<RealIpInfo | null>(null);
  const [isFetchingIp, setIsFetchingIp] = useState<boolean>(false);
  const [dnsCheck, setDnsCheck] = useState<DnsCheckResult | null>(null);
  const [isCheckingDns, setIsCheckingDns] = useState<boolean>(false);

  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [userDisplayName, setUserDisplayName] = useState<string | null>(null);
  const [userUsername, setUserUsername] = useState<string | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState<boolean>(false);
  const [authInitialMode, setAuthInitialMode] = useState<'login' | 'register'>('login');
  const [isAdmin, setIsAdmin] = useState<boolean>(false);
  const [myReports, setMyReports] = useState<IssueReportRecord[]>([]);
  const [mySpeedLogs, setMySpeedLogs] = useState<SpeedLogRecord[]>([]);
  const [myPaymentRequests, setMyPaymentRequests] = useState<PaymentRequestRecord[]>([]);

  const [paymentConfig, setPaymentConfig] = useState<PaymentConfig>(DEFAULT_PAYMENT_CONFIG);
  const [affiliateConfig, setAffiliateConfig] = useState<AffiliateConfig>(DEFAULT_AFFILIATE_CONFIG);
  const [myAffiliatePartner, setMyAffiliatePartner] = useState<AffiliatePartnerRecord | null>(null);
  const [myReferrals, setMyReferrals] = useState<ReferralRecord[]>([]);
  const [myInboundReferral, setMyInboundReferral] = useState<ReferralRecord | null>(null);
  const [myAffiliatePayouts, setMyAffiliatePayouts] = useState<AffiliatePayoutRecord[]>([]);

  const [allReports, setAllReports] = useState<IssueReportRecord[]>([]);
  const [allUsers, setAllUsers] = useState<UserProfileRecord[]>([]);
  const [adminRoles, setAdminRoles] = useState<AdminRoleRecord[]>([]);
  const [allPaymentRequests, setAllPaymentRequests] = useState<PaymentRequestRecord[]>([]);
  const [allAffiliatePartners, setAllAffiliatePartners] = useState<AffiliatePartnerRecord[]>([]);
  const [allReferrals, setAllReferrals] = useState<ReferralRecord[]>([]);
  const [allAffiliatePayouts, setAllAffiliatePayouts] = useState<AffiliatePayoutRecord[]>([]);
  const [myDevices, setMyDevices] = useState<UserDeviceRecord[]>([]);
  const [myNotifications, setMyNotifications] = useState<UserNotificationRecord[]>([]);
  const [notifPopoverOpen, setNotifPopoverOpen] = useState<boolean>(false);
  const [allPromoCoupons, setAllPromoCoupons] = useState<PromoCouponRecord[]>([]);
  const [adminAuditLogs, setAdminAuditLogs] = useState<AdminAuditLogRecord[]>([]);

  const [emailLinkConfirmOpen, setEmailLinkConfirmOpen] = useState(false);
  const [emailLinkInput, setEmailLinkInput] = useState('');
  const [emailLinkError, setEmailLinkError] = useState<string | null>(null);

  const [speedSnapshot, setSpeedSnapshot] = useState<SpeedSnapshot>({
    downloadMbps: 0,
    uploadMbps: 0,
    sessionMb: 0,
    history: INITIAL_HISTORY,
  });

  const connectTimersRef = useRef<number[]>([]);
  const isSignedInVerified = Boolean(currentUser && currentUser.emailVerified);
  const t = useMemo(() => getTranslations(securitySettings.language), [securitySettings.language]);

  useEffect(() => {
    document.documentElement.lang = securitySettings.language;
    document.documentElement.dir = t.dir;
  }, [securitySettings.language, t.dir]);

  const clearConnectTimers = useCallback(() => {
    connectTimersRef.current.forEach((id) => window.clearTimeout(id));
    connectTimersRef.current = [];
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(
        'zenopass_tuning',
        JSON.stringify({
          mtuSize,
          keepaliveSeconds,
          lanBypass,
          dohEnabled,
          vpnTransportMode,
        })
      );
    } catch {
      // ignore storage errors
    }
  }, [mtuSize, keepaliveSeconds, lanBypass, dohEnabled, vpnTransportMode]);

  useEffect(() => {
    try {
      localStorage.setItem('zenopass_easy_mode', String(easyMode));
    } catch {
      // ignore storage errors
    }
  }, [easyMode]);

  useEffect(() => {
    try {
      localStorage.setItem('zenopass_quickstart_hidden', String(quickStartDismissed));
    } catch {
      // ignore storage errors
    }
  }, [quickStartDismissed]);

  useEffect(() => {
    const onGlobalKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setQuickFindOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onGlobalKey);
    return () => window.removeEventListener('keydown', onGlobalKey);
  }, []);

  const fetchRealIp = useCallback(async () => {
    setIsFetchingIp(true);
    const detectBrowserDeviceHint = () => {
      const ua = typeof navigator !== 'undefined' ? navigator.userAgent.toLowerCase() : '';
      if (!ua) return 'Web Browser';
      if (ua.includes('smart-tv') || ua.includes('smarttv') || ua.includes('android tv') || ua.includes('googletv')) {
        return 'Smart TV';
      }
      if (ua.includes('iphone') || ua.includes('ipad') || ua.includes('ipod')) return 'iOS / iPadOS';
      if (ua.includes('android')) return 'Android Mobile';
      if (ua.includes('windows')) return 'Windows Desktop';
      if (ua.includes('macintosh') || ua.includes('mac os')) return 'macOS Desktop';
      if (ua.includes('linux')) return 'Linux Desktop';
      return 'Web Browser';
    };

    try {
      const res = await fetch('/api/network/ip-check', { cache: 'no-store' });
      const contentType = res.headers.get('content-type') || '';
      if (res.ok && contentType.includes('application/json')) {
        const data = (await res.json()) as RealIpInfo;
        if (data?.detectedIp) {
          setRealIpInfo(data);
          return;
        }
      }
    } catch {
      // Fall back to direct HTTPS GeoIP lookup below
    }

    try {
      const geoRes = await fetch('https://ipwho.is/', {
        cache: 'no-store',
        signal: AbortSignal.timeout(4500),
      });
      if (geoRes.ok) {
        const json = (await geoRes.json()) as {
          success?: boolean;
          ip?: string;
          type?: string;
          city?: string;
          country?: string;
          country_code?: string;
          connection?: { isp?: string; asn?: number; org?: string };
          timezone?: { id?: string };
        };
        if (json.success !== false && json.ip) {
          setRealIpInfo({
            detectedIp: json.ip,
            ipVersion: json.ip.includes(':') ? 'IPv6' : 'IPv4',
            tlsEncrypted: window.location.protocol === 'https:',
            httpVersion: '2.0',
            host: window.location.host,
            acceptLanguage: navigator.language || 'en-US',
            forwardedChainLength: 1,
            deviceHint: detectBrowserDeviceHint(),
            proxyHeaderDetected: false,
            city: json.city,
            country: json.country,
            countryCode: json.country_code,
            isp: json.connection?.isp || json.connection?.org,
            asn: json.connection?.asn ? `AS${json.connection.asn}` : undefined,
            timezone: json.timezone?.id || Intl.DateTimeFormat().resolvedOptions().timeZone,
            isLocalNetwork: false,
            timestamp: new Date().toISOString(),
          });
          return;
        }
      }
    } catch {
      // Final minimal IP lookup fallback
      try {
        const ipRes = await fetch('https://api64.ipify.org?format=json', {
          cache: 'no-store',
          signal: AbortSignal.timeout(3500),
        });
        if (ipRes.ok) {
          const ipJson = (await ipRes.json()) as { ip?: string };
          if (ipJson.ip) {
            setRealIpInfo({
              detectedIp: ipJson.ip,
              ipVersion: ipJson.ip.includes(':') ? 'IPv6' : 'IPv4',
              tlsEncrypted: window.location.protocol === 'https:',
              httpVersion: '2.0',
              host: window.location.host,
              acceptLanguage: navigator.language || 'en-US',
              forwardedChainLength: 1,
              deviceHint: detectBrowserDeviceHint(),
              proxyHeaderDetected: false,
              timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
              isLocalNetwork: false,
              timestamp: new Date().toISOString(),
            });
          }
        }
      } catch {
        // Keep previous state
      }
    } finally {
      setIsFetchingIp(false);
    }
  }, []);

  const runDnsCheck = useCallback(async (domain?: string) => {
    setIsCheckingDns(true);
    const cleaned = domain
      ? domain.trim().toLowerCase().replace(/^https?:\/\//, '').split('/')[0]
      : '';
    const targetDomain = /^[a-z0-9.-]{3,100}$/.test(cleaned) && cleaned.includes('.') ? cleaned : 'example.com';

    try {
      const query = cleaned ? `?domain=${encodeURIComponent(cleaned)}` : '';
      const res = await fetch(`/api/network/dns-check${query}`, { cache: 'no-store' });
      const contentType = res.headers.get('content-type') || '';
      if (res.ok && contentType.includes('application/json')) {
        const data = (await res.json()) as DnsCheckResult;
        if (Array.isArray(data?.resolvedIps)) {
          setDnsCheck(data);
          return;
        }
      }
    } catch {
      // Fall back to direct Cloudflare DoH probe below
    }

    try {
      const started = performance.now();
      const dohRes = await fetch(
        `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(targetDomain)}&type=A`,
        {
          headers: { Accept: 'application/dns-json' },
          cache: 'no-store',
          signal: AbortSignal.timeout(4000),
        }
      );
      if (dohRes.ok) {
        const dohJson = (await dohRes.json()) as {
          AD?: boolean;
          Answer?: Array<{ type: number; data: string }>;
        };
        const resolvedIps = (dohJson.Answer || [])
          .filter((a) => a.type === 1 && typeof a.data === 'string')
          .map((a) => a.data)
          .slice(0, 6);
        setDnsCheck({
          resolvers: ['1.1.1.1 (DoH Edge)'],
          sampleDomain: targetDomain,
          lookupMs: Math.max(1, Math.round(performance.now() - started)),
          resolvedIps,
          ipv6Reachable: false,
          dohReady: true,
          dnssecSupported: Boolean(dohJson.AD || resolvedIps.length > 0),
          checkedAt: new Date().toISOString(),
        });
      }
    } catch {
      // keep previous state
    } finally {
      setIsCheckingDns(false);
    }
  }, []);

  useEffect(() => {
    void fetchRealIp();
    void runDnsCheck();
  }, [fetchRealIp, runDnsCheck]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const refParam = params.get('ref');
    const tvPairParam = params.get('tvpair');
    if (tvPairParam) {
      setActiveTab('apps');
      params.delete('tvpair');
    }
    if (refParam) {
      savePendingReferralCode(refParam);
      if (!isSignInWithEmailLink(auth, window.location.href)) {
        params.delete('ref');
      }
    }
    if ((refParam || tvPairParam) && !isSignInWithEmailLink(auth, window.location.href)) {
      const nextUrl =
        window.location.pathname + (params.toString() ? `?${params.toString()}` : '');
      window.history.replaceState({}, '', nextUrl);
    }

    void getRedirectResult(auth).catch(() => {
      // ignore missing redirect result
    });

    if (isSignInWithEmailLink(auth, window.location.href)) {
      let savedEmail = '';
      try {
        savedEmail = localStorage.getItem(EMAIL_LINK_STORAGE_KEY) || '';
      } catch {
        savedEmail = '';
      }
      if (savedEmail) {
        void signInWithEmailLink(auth, savedEmail, window.location.href)
          .then(() => {
            try {
              localStorage.removeItem(EMAIL_LINK_STORAGE_KEY);
            } catch {
              // ignore
            }
            window.history.replaceState({}, '', window.location.pathname);
          })
          .catch((err) => {
            setEmailLinkError(err instanceof Error ? err.message : 'Unable to verify email link.');
            setEmailLinkConfirmOpen(true);
          });
      } else {
        setEmailLinkConfirmOpen(true);
      }
    }
  }, []);

  useEffect(() => {
    const unsubServers = subscribeServers((list) => {
      setServers(list);
    });
    const unsubPayConfig = subscribePaymentConfig((cfg) => {
      setPaymentConfig(cfg);
    });
    const unsubAffConfig = subscribeAffiliateConfig((cfg) => {
      setAffiliateConfig(cfg);
    });
    return () => {
      unsubServers();
      unsubPayConfig();
      unsubAffConfig();
    };
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setCurrentUser(user);
      if (!user || !user.emailVerified) {
        setIsAdmin(false);
        setUserDisplayName(null);
        setUserUsername(null);
        setMyReports([]);
        setMySpeedLogs([]);
        setMyPaymentRequests([]);
        setMyAffiliatePartner(null);
        setMyReferrals([]);
        setMyInboundReferral(null);
        setMyAffiliatePayouts([]);
        setMyDevices([]);
        setMyNotifications([]);
        setNotifPopoverOpen(false);
        setAllReports([]);
        setAllUsers([]);
        setAdminRoles([]);
        setAllPaymentRequests([]);
        setAllAffiliatePartners([]);
        setAllReferrals([]);
        setAllAffiliatePayouts([]);
        setAllPromoCoupons([]);
        setAdminAuditLogs([]);
        return;
      }

      const profile = await ensureUserProfile(user, undefined, undefined, {
        language: detectPreferredLanguage(),
      });
      await recordPendingReferralOnAuth(user);
      setCurrentPlan(profile.plan);
      setConnectionAccessTier(profile.plan === 'pro' ? 'pro' : 'free');
      setUserDisplayName(profile.displayName || user.displayName || null);
      setUserUsername(profile.username || null);
      setSelectedServerId(profile.preferredServerId || 'de-fra');
      setSecuritySettings(profileToSecuritySettings(profile));
      if (profile.language) {
        savePreferredLanguage(profile.language);
      }

      const adminStatus = await checkIsAdminUser(user);
      setIsAdmin(adminStatus);
    });

    return () => unsub();
  }, []);

  useEffect(() => {
    if (!currentUser || !currentUser.emailVerified) return;
    const unsubReports = subscribeMyIssueReports(currentUser.uid, setMyReports);
    const unsubSpeed = subscribeMySpeedLogs(currentUser.uid, setMySpeedLogs);
    const unsubMyPay = subscribeMyPaymentRequests(currentUser.uid, setMyPaymentRequests);
    const unsubPartner = subscribeMyAffiliatePartner(currentUser.uid, setMyAffiliatePartner);
    const unsubMyRefs = subscribeMyReferrals(currentUser.uid, setMyReferrals);
    const unsubInbound = subscribeMyInboundReferral(currentUser.uid, setMyInboundReferral);
    const unsubMyPayouts = subscribeMyAffiliatePayouts(currentUser.uid, setMyAffiliatePayouts);
    const unsubMyDevices = subscribeMyDevices(currentUser.uid, setMyDevices);
    const unsubMyNotifs = subscribeMyNotifications(currentUser.uid, setMyNotifications);
    return () => {
      unsubReports();
      unsubSpeed();
      unsubMyPay();
      unsubPartner();
      unsubMyRefs();
      unsubInbound();
      unsubMyPayouts();
      unsubMyDevices();
      unsubMyNotifs();
    };
  }, [currentUser]);

  useEffect(() => {
    if (!isAdmin || !currentUser?.emailVerified) return;
    const unsubAllReports = subscribeAllIssueReports(setAllReports);
    const unsubAllUsers = subscribeAllUsers(setAllUsers);
    const unsubAdmins = subscribeAdminRoles(setAdminRoles);
    const unsubAllPay = subscribeAllPaymentRequests(setAllPaymentRequests);
    const unsubAllPartners = subscribeAllAffiliatePartners(setAllAffiliatePartners);
    const unsubAllRefs = subscribeAllReferrals(setAllReferrals);
    const unsubAllPayouts = subscribeAllAffiliatePayouts(setAllAffiliatePayouts);
    const unsubCoupons = subscribeAllPromoCoupons(setAllPromoCoupons);
    const unsubAuditLogs = subscribeAdminAuditLogs(setAdminAuditLogs);
    return () => {
      unsubAllReports();
      unsubAllUsers();
      unsubAdmins();
      unsubAllPay();
      unsubAllPartners();
      unsubAllRefs();
      unsubAllPayouts();
      unsubCoupons();
      unsubAuditLogs();
    };
  }, [isAdmin, currentUser]);

  const selectedServer = useMemo(
    () => servers.find((s) => s.id === selectedServerId) ?? servers[0] ?? INITIAL_SERVERS[0],
    [servers, selectedServerId]
  );

  const entryServer = useMemo(
    () => servers.find((s) => s.id === securitySettings.multiHopEntryId),
    [servers, securitySettings.multiHopEntryId]
  );

  const quickServers = useMemo(() => {
    const preferred = servers.filter((s) =>
      ['de-fra', 'us-nyc', 'uk-lon', 'sg-sin'].includes(s.id)
    );
    return (preferred.length > 0 ? preferred : servers).slice(0, 3);
  }, [servers]);

  const startConnectionSequence = useCallback(
    (targetServer: VpnServer, protocol: VpnProtocol) => {
      clearConnectTimers();
      setConnectionState('connecting');
      setElapsedSeconds(0);
      setConnectingStep(`Negotiating ${protocol} keys with ${targetServer.city}...`);

      const t1 = window.setTimeout(() => {
        setConnectingStep(`Assigning masked exit IP (${targetServer.maskedIp})...`);
      }, 600);

      const t2 = window.setTimeout(() => {
        setConnectionState('protected');
        setConnectingStep('Tunnel verified.');
      }, 1250);

      connectTimersRef.current = [t1, t2];
    },
    [clearConnectTimers]
  );

  const disconnectTunnel = useCallback(() => {
    clearConnectTimers();
    setConnectionState('disconnected');
    setElapsedSeconds(0);
    setSpeedSnapshot({
      downloadMbps: 0,
      uploadMbps: 0,
      sessionMb: 0,
      history: INITIAL_HISTORY,
    });
  }, [clearConnectTimers]);

  const triggerProUpgradeFlow = useCallback((reason?: string) => {
    setProGateNotice(
      reason || 'Upgrade to ZenoPass Pro to unlock all Paid global countries and unthrottled 10 Gbps speed.'
    );
    setServerDrawerOpen(false);
    setActiveTab('plans');
    setUpgradePromptTrigger((n) => n + 1);
  }, []);

  const handleToggleConnection = useCallback(() => {
    if (connectionState === 'disconnected') {
      const effectiveTier: 'free' | 'pro' =
        connectionAccessTier === 'pro' && currentPlan === 'pro' ? 'pro' : 'free';
      setConnectionAccessTier(effectiveTier);
      startConnectionSequence(selectedServer, securitySettings.protocol);
    } else {
      disconnectTunnel();
    }
  }, [
    connectionAccessTier,
    connectionState,
    currentPlan,
    disconnectTunnel,
    securitySettings.protocol,
    selectedServer,
    startConnectionSequence,
  ]);

  const handleSelectServer = useCallback(
    (server: VpnServer, accessTier?: 'free' | 'pro') => {
      const effectiveTier: 'free' | 'pro' =
        accessTier ?? (currentPlan === 'pro' ? 'pro' : 'free');
      if (effectiveTier === 'pro' && currentPlan !== 'pro') {
        triggerProUpgradeFlow(
          `${server.country} — ${server.city} (Pro 10 Gbps) requires ZenoPass Pro, or tap Activate Free to connect right away at $0.`
        );
        return;
      }
      setProGateNotice(null);
      setConnectionAccessTier(effectiveTier);
      setSelectedServerId(server.id);
      setServerDrawerOpen(false);
      if (isSignedInVerified && currentUser) {
        void updateUserProfileFields(currentUser.uid, { preferredServerId: server.id });
      }
      startConnectionSequence(server, securitySettings.protocol);
    },
    [
      currentPlan,
      currentUser,
      isSignedInVerified,
      securitySettings.protocol,
      startConnectionSequence,
      triggerProUpgradeFlow,
    ]
  );

  const handleConnectNearestGeo = useCallback(() => {
    const continentHint = detectLocalContinentHint(realIpInfo);
    const accessible = servers.filter((s) => s.status === 'online');
    const regional = accessible.filter((s) => (s.continent || 'Europe') === continentHint);
    const pool = regional.length > 0 ? regional : accessible;
    const best = [...pool].sort((a, b) => a.pingMs - b.pingMs)[0];
    if (best) {
      handleSelectServer(best, currentPlan === 'pro' ? 'pro' : 'free');
    }
  }, [currentPlan, handleSelectServer, realIpInfo, servers]);

  const handleToggleFavorite = useCallback((serverId: string) => {
    setFavoriteIds((prev) =>
      prev.includes(serverId) ? prev.filter((id) => id !== serverId) : [...prev, serverId]
    );
  }, []);

  const handleRefreshLatency = useCallback(() => {
    setIsRefreshingPing(true);
    window.setTimeout(() => {
      setServers((prev) =>
        prev.map((server) => {
          const jitter = Math.floor(Math.random() * 7) - 3;
          const nextPing = Math.max(9, server.pingMs + jitter);
          const loadDelta = Math.floor(Math.random() * 5) - 2;
          const nextLoad = Math.min(89, Math.max(8, server.loadPercent + loadDelta));
          return { ...server, pingMs: nextPing, loadPercent: nextLoad };
        })
      );
      setIsRefreshingPing(false);
    }, 600);
  }, []);

  const handleToggleSetting = useCallback(
    (
      key:
        | 'killSwitch'
        | 'autoConnectUntrustedWifi'
        | 'adTrackerBlocker'
        | 'webrtcShield'
        | 'ipv6LeakShield'
        | 'multiHopEnabled'
    ) => {
      setSecuritySettings((prev) => {
        const nextVal = !prev[key];
        if (isSignedInVerified && currentUser) {
          void updateUserProfileFields(currentUser.uid, { [key]: nextVal });
        }
        return { ...prev, [key]: nextVal };
      });
    },
    [currentUser, isSignedInVerified]
  );

  const handleSelectProtocol = useCallback(
    (protocol: VpnProtocol) => {
      setSecuritySettings((prev) => {
        if (prev.protocol === protocol) return prev;
        if (isSignedInVerified && currentUser) {
          void updateUserProfileFields(currentUser.uid, { preferredProtocol: protocol });
        }
        if (connectionState === 'protected') {
          startConnectionSequence(selectedServer, protocol);
        }
        return { ...prev, protocol };
      });
    },
    [connectionState, currentUser, isSignedInVerified, selectedServer, startConnectionSequence]
  );

  const handleUpdateAdvanced = useCallback(
    (updates: Partial<SecuritySettings>) => {
      setSecuritySettings((prev) => {
        if (isSignedInVerified && currentUser) {
          const { protocol, ...rest } = updates;
          const firestoreUpdates = protocol
            ? { ...rest, preferredProtocol: protocol }
            : rest;
          void updateUserProfileFields(currentUser.uid, firestoreUpdates);
        }
        return { ...prev, ...updates };
      });
    },
    [currentUser, isSignedInVerified]
  );

  const handleChangeLanguage = useCallback(
    (lang: SupportedLanguage) => {
      savePreferredLanguage(lang);
      handleUpdateAdvanced({ language: lang });
    },
    [handleUpdateAdvanced]
  );

  const handleSelectPreset = useCallback(
    (preset: ConnectionPreset) => {
      setActivePreset(preset);
      let nextUpdates: Partial<SecuritySettings> = {};
      let targetNode: VpnServer | undefined;

      const accessibleServers = servers.filter((s) => s.status === 'online');

      if (preset === 'balanced') {
        nextUpdates = { protocol: 'WireGuard', multiHopEnabled: false };
      } else if (preset === 'streaming') {
        nextUpdates = { protocol: 'WireGuard', multiHopEnabled: false };
        targetNode = accessibleServers.find((s) => s.tags.includes('streaming'));
      } else if (preset === 'gaming') {
        nextUpdates = { protocol: 'WireGuard', multiHopEnabled: false };
        targetNode = [...accessibleServers]
          .filter((s) => s.tags.includes('gaming'))
          .sort((a, b) => a.pingMs - b.pingMs)[0];
      } else if (preset === 'stealth') {
        nextUpdates = {
          protocol: 'ZenoStealth',
          multiHopEnabled: true,
          killSwitch: true,
          webrtcShield: true,
          ipv6LeakShield: true,
        };
      }

      handleUpdateAdvanced(nextUpdates);
      if (targetNode) {
        setSelectedServerId(targetNode.id);
        if (connectionState === 'protected') {
          startConnectionSequence(targetNode, nextUpdates.protocol || securitySettings.protocol);
        }
      } else if (connectionState === 'protected' && nextUpdates.protocol) {
        startConnectionSequence(selectedServer, nextUpdates.protocol);
      }
    },
    [
      connectionState,
      currentPlan,
      handleUpdateAdvanced,
      securitySettings.protocol,
      selectedServer,
      servers,
      startConnectionSequence,
    ]
  );

  const handleUpdatePlan = useCallback(
    async (plan: AccountPlan) => {
      setCurrentPlan(plan);
      setConnectionAccessTier(plan === 'pro' ? 'pro' : 'free');
      setProGateNotice(null);
      if (isSignedInVerified && currentUser) {
        await updateUserProfileFields(currentUser.uid, { plan });
      }
    },
    [currentUser, isSignedInVerified]
  );

  const handleActivateProFromServers = useCallback(
    async (targetServer: VpnServer) => {
      await handleUpdatePlan('pro');
      setConnectionAccessTier('pro');
      setSelectedServerId(targetServer.id);
      setServerDrawerOpen(false);
      if (isSignedInVerified && currentUser) {
        void updateUserProfileFields(currentUser.uid, { preferredServerId: targetServer.id });
      }
      startConnectionSequence(targetServer, securitySettings.protocol);
    },
    [currentUser, handleUpdatePlan, isSignedInVerified, securitySettings.protocol, startConnectionSequence]
  );

  const handleSignOut = useCallback(async () => {
    await signOut(auth);
    setActiveTab('connect');
  }, []);

  const handleAuthSuccess = useCallback(
    async (user: User, displayNameOverride?: string, usernameOverride?: string) => {
      if (user.emailVerified) {
        const profile = await ensureUserProfile(user, displayNameOverride, usernameOverride, {
          language: securitySettings.language,
          preferredServerId: selectedServerId,
        });
        await recordPendingReferralOnAuth(user);
        setCurrentPlan(profile.plan);
        setConnectionAccessTier(profile.plan === 'pro' ? 'pro' : 'free');
        setUserDisplayName(profile.displayName || user.displayName || null);
        setUserUsername(profile.username || null);
        setSelectedServerId(profile.preferredServerId || 'de-fra');
        setSecuritySettings(profileToSecuritySettings(profile));
        if (profile.language) {
          savePreferredLanguage(profile.language);
        }
        const adminStatus = await checkIsAdminUser(user);
        setIsAdmin(adminStatus);
      }
    },
    [securitySettings.language, selectedServerId]
  );

  const handleSaveProfileIdentity = useCallback(
    async ({ displayName, username }: { displayName: string; username: string }) => {
      if (!currentUser) return;
      const cleanName = displayName.trim().slice(0, 80);
      if (cleanName) {
        await updateProfile(currentUser, { displayName: cleanName });
        await updateUserProfileFields(currentUser.uid, { displayName: cleanName });
        setUserDisplayName(cleanName);
      }
      if (username && username !== userUsername) {
        const claimed = await claimUsername(
          currentUser.uid,
          username,
          userUsername || undefined
        );
        setUserUsername(claimed);
      }
    },
    [currentUser, userUsername]
  );

  const handleSendPasswordReset = useCallback(async () => {
    if (!currentUser?.email) {
      throw new Error('No verified email address on this account.');
    }
    await sendPasswordResetEmail(auth, currentUser.email);
  }, [currentUser]);

  useEffect(() => {
    if (connectionState !== 'protected') return;

    const rawBaseDown =
      securitySettings.protocol === 'WireGuard'
        ? 220
        : securitySettings.protocol === 'ZenoStealth'
          ? 165
          : 140;
    const isProTunnel = currentPlan === 'pro' && connectionAccessTier === 'pro';
    const baseDown = isProTunnel
      ? rawBaseDown
      : Math.min(rawBaseDown, paymentConfig.freeUserSpeedCapMbps);
    const baseUp = isProTunnel
      ? securitySettings.protocol === 'WireGuard'
        ? 72
        : 46
      : Math.min(28, Math.max(8, Math.round(paymentConfig.freeUserSpeedCapMbps * 0.4)));

    const interval = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
      setSpeedSnapshot((prev) => {
        const down = Math.max(
          8,
          Number(
            Math.min(
              isProTunnel ? 900 : paymentConfig.freeUserSpeedCapMbps,
              baseDown + (Math.random() * 24 - 12)
            ).toFixed(1)
          )
        );
        const up = Math.max(4, Number((baseUp + (Math.random() * 12 - 6)).toFixed(1)));
        const deltaMb = (down + up) / 8 / 12;
        const nextHistory = [...prev.history.slice(1), down];
        return {
          downloadMbps: down,
          uploadMbps: up,
          sessionMb: prev.sessionMb + deltaMb,
          history: nextHistory,
        };
      });
    }, 1000);

    return () => window.clearInterval(interval);
  }, [
    connectionAccessTier,
    connectionState,
    currentPlan,
    paymentConfig.freeUserSpeedCapMbps,
    securitySettings.protocol,
  ]);

  useEffect(() => () => clearConnectTimers(), [clearConnectTimers]);

  useEffect(() => {
    if (!serverDrawerOpen && !slideMenuOpen && !mobileMoreOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setServerDrawerOpen(false);
        setSlideMenuOpen(false);
        setMobileMoreOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [serverDrawerOpen, slideMenuOpen, mobileMoreOpen]);

  const navItems = useMemo(() => {
    const base: Array<{ id: NavTab; label: string; mobileLabel: string; subtitle: string }> = [
      {
        id: 'connect',
        label: t.nav.connect.label,
        mobileLabel: t.nav.connect.mobileLabel,
        subtitle: t.nav.connect.subtitle,
      },
      {
        id: 'servers',
        label: t.nav.servers.label,
        mobileLabel: t.nav.servers.mobileLabel,
        subtitle: t.nav.servers.subtitle,
      },
      {
        id: 'speed',
        label: t.nav.speed.label,
        mobileLabel: t.nav.speed.mobileLabel,
        subtitle: t.nav.speed.subtitle,
      },
      {
        id: 'ipcheck',
        label: t.nav.ipcheck.label,
        mobileLabel: t.nav.ipcheck.mobileLabel,
        subtitle: t.nav.ipcheck.subtitle,
      },
      {
        id: 'apps',
        label: t.nav.apps.label,
        mobileLabel: t.nav.apps.mobileLabel,
        subtitle: t.nav.apps.subtitle,
      },
      {
        id: 'security',
        label: t.nav.security.label,
        mobileLabel: t.nav.security.mobileLabel,
        subtitle: t.nav.security.subtitle,
      },
      {
        id: 'affiliate',
        label: t.nav.affiliate.label,
        mobileLabel: t.nav.affiliate.mobileLabel,
        subtitle: t.nav.affiliate.subtitle,
      },
      {
        id: 'support',
        label: t.nav.support.label,
        mobileLabel: t.nav.support.mobileLabel,
        subtitle: t.nav.support.subtitle,
      },
      {
        id: 'plans',
        label: t.nav.plans.label,
        mobileLabel: t.nav.plans.mobileLabel,
        subtitle: t.nav.plans.subtitle,
      },
      {
        id: 'account',
        label: t.nav.account.label,
        mobileLabel: t.nav.account.mobileLabel,
        subtitle: t.nav.account.subtitle,
      },
    ];
    if (isAdmin) {
      base.push({
        id: 'admin',
        label: t.nav.admin.label,
        mobileLabel: t.nav.admin.mobileLabel,
        subtitle: t.nav.admin.subtitle,
      });
    }
    return base;
  }, [isAdmin, t]);

  const navIcon = (tab: NavTab, active: boolean, sizeCls = 'h-4 w-4') => {
    const cls = `${sizeCls} shrink-0 ${active ? 'text-[#00E5FF]' : 'text-slate-400'}`;
    switch (tab) {
      case 'connect':
        return <Shield className={cls} />;
      case 'servers':
        return <Globe className={cls} />;
      case 'speed':
        return <Gauge className={cls} />;
      case 'ipcheck':
        return <Fingerprint className={cls} />;
      case 'apps':
        return <Tv className={cls} />;
      case 'security':
        return <SlidersHorizontal className={cls} />;
      case 'affiliate':
        return <Gift className={cls} />;
      case 'support':
        return <LifeBuoy className={cls} />;
      case 'plans':
        return <CreditCard className={cls} />;
      case 'account':
        return <UserIcon className={cls} />;
      case 'admin':
        return <Terminal className={cls} />;
    }
  };

  const navGroups = useMemo(() => {
    const byId = new Map(navItems.map((item) => [item.id, item]));
    const pick = (ids: NavTab[]) =>
      ids.map((id) => byId.get(id)).filter((x): x is NonNullable<typeof x> => Boolean(x));

    const groups = [
      { title: 'VPN Client', items: pick(['connect', 'servers', 'apps']) },
      { title: 'Diagnostics & Privacy', items: pick(['speed', 'ipcheck', 'security']) },
      { title: 'Account & Support', items: pick(['account', 'plans', 'affiliate', 'support']) },
    ];
    if (isAdmin && byId.has('admin')) {
      groups.push({ title: 'Operations', items: pick(['admin']) });
    }
    return groups;
  }, [isAdmin, navItems]);

  const activeNavMeta = navItems.find((i) => i.id === activeTab) ?? navItems[0];
  const unreadNotificationsCount = useMemo(
    () => myNotifications.filter((n) => !n.read).length,
    [myNotifications]
  );

  const openAuth = (mode: 'login' | 'register' = 'login') => {
    setAuthInitialMode(mode);
    setAuthModalOpen(true);
  };

  const accountDisplayLabel = isSignedInVerified
    ? userUsername
      ? `@${userUsername}`
      : userDisplayName || currentUser?.email || 'Member'
    : 'Guest Session';

  return (
    <div dir={t.dir} className="min-h-screen bg-[#070B12] text-slate-100 flex overflow-x-hidden">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 lg:start-0 border-e border-white/[0.07] bg-[#0B101B]">
        <div className="flex h-16 items-center justify-between border-b border-white/[0.07] px-5">
          <button
            type="button"
            onClick={() => setActiveTab('connect')}
            className="flex items-center gap-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00E5FF] rounded-lg"
          >
            <ZenoEmblem size={30} active={connectionState === 'protected'} />
            <div>
              <div className="font-display text-base font-bold tracking-tight text-white leading-none">
                ZenoPass
              </div>
              <div className="mt-0.5 text-[10px] font-medium tracking-wider uppercase text-slate-500">
                {t.tagline}
              </div>
            </div>
          </button>
          <span
            className={`h-2 w-2 rounded-full ${
              connectionState === 'protected'
                ? 'bg-[#00E5FF] shadow-[0_0_8px_#00E5FF]'
                : connectionState === 'connecting'
                  ? 'bg-[#A78BFA]'
                  : 'bg-slate-600'
            }`}
            title={
              connectionState === 'protected'
                ? 'VPN Protected'
                : connectionState === 'connecting'
                  ? 'Connecting'
                  : 'Disconnected'
            }
          />
        </div>

        <nav className="flex-1 space-y-5 px-3 py-5 overflow-y-auto" aria-label="Primary navigation">
          {navGroups.map((group) => (
            <div key={group.title}>
              <div className="px-3 mb-1.5 text-[10.5px] font-semibold uppercase tracking-wider text-slate-500">
                {group.title}
              </div>
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const active = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setProGateNotice(null);
                        setActiveTab(item.id);
                      }}
                      className={`group relative flex w-full min-h-[38px] items-center gap-3 rounded-lg px-3 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00E5FF] ${
                        active
                          ? 'bg-[#00E5FF]/[0.10] text-white font-medium'
                          : 'text-slate-400 hover:bg-white/[0.04] hover:text-slate-100'
                      }`}
                    >
                      {active && (
                        <span
                          aria-hidden="true"
                          className="absolute start-0 top-1.5 bottom-1.5 w-[3px] rounded-e-full bg-[#00E5FF]"
                        />
                      )}
                      {navIcon(item.id, active, 'h-4 w-4')}
                      <span className="text-[13px] leading-none truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="border-t border-white/[0.07] p-3.5">
          <div className="rounded-xl border border-white/[0.07] bg-[#0E1420] p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-medium text-white truncate">{accountDisplayLabel}</span>
              <span
                className={`text-[11px] font-semibold shrink-0 ${
                  currentPlan === 'pro' ? 'text-[#00E5FF]' : 'text-slate-400'
                }`}
              >
                {currentPlan === 'pro' ? 'Pro' : 'Free'}
              </span>
            </div>
            {isSignedInVerified && currentUser?.email && (
              <div className="text-[11px] text-slate-400 truncate">{currentUser.email}</div>
            )}
            {!isSignedInVerified ? (
              <button
                type="button"
                onClick={() => openAuth('login')}
                className="w-full min-h-[38px] rounded-lg bg-[#00E5FF] px-3 py-1.5 text-xs font-semibold text-[#070B12] hover:bg-cyan-300 transition-colors"
              >
                {t.signInRegister}
              </button>
            ) : currentPlan === 'freemium' ? (
              <button
                type="button"
                onClick={() => setActiveTab('plans')}
                className="w-full min-h-[38px] rounded-lg bg-[#7C3AED] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#6D28D9] transition-colors"
              >
                {t.upgradeToPro}
              </button>
            ) : null}
            <div className="pt-1">
              <PWAInstallButton variant="compact" />
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex flex-1 flex-col lg:ps-64 min-w-0">
        <header className="sticky top-0 z-30 flex h-14 sm:h-16 items-center justify-between gap-2 border-b border-white/[0.07] bg-[#070B12]/90 px-3.5 sm:px-8 backdrop-blur-xl">
          <div className="flex items-center gap-2.5 min-w-0">
            {/* Mobile Slide Menu Trigger */}
            <button
              type="button"
              onClick={() => setSlideMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-white/[0.08] bg-[#0E1420] text-slate-200 hover:border-[#00E5FF]/40 hover:text-[#00E5FF] transition-colors"
            >
              <Menu className="h-5 w-5" />
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('connect')}
              className="lg:hidden flex items-center gap-2 shrink-0 min-h-[40px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00E5FF] rounded-lg"
            >
              <ZenoEmblem size={24} active={connectionState === 'protected'} />
              <span className="font-display text-base font-bold tracking-tight text-white whitespace-nowrap">
                ZenoPass
              </span>
            </button>

            <div className="hidden lg:flex items-center gap-2 text-xs text-slate-400">
              <span className="text-slate-500">ZenoPass</span>
              <span aria-hidden="true">/</span>
              <span className="text-sm font-medium text-white">{activeNavMeta.label}</span>
              <span className="mx-1 text-slate-700" aria-hidden="true">
                ·
              </span>
              <span className="font-mono text-[11px] text-slate-400">
                {selectedServer.regionCode} · {securitySettings.protocol}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Global 15-Language Quick Selector */}
            <div className="hidden sm:flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#0E1420] pl-2.5 h-9">
              <Languages className="h-3.5 w-3.5 text-[#00E5FF] shrink-0" aria-hidden="true" />
              <label htmlFor="header-lang" className="sr-only">
                Language
              </label>
              <select
                id="header-lang"
                value={securitySettings.language}
                onChange={(e) => handleChangeLanguage(e.target.value as SupportedLanguage)}
                className="zeno-select bg-transparent text-xs font-medium text-slate-200 focus:outline-none cursor-pointer h-full"
              >
                {LANGUAGE_OPTIONS.map((lang) => (
                  <option key={lang.code} value={lang.code} className="bg-[#0E1420] text-white">
                    {lang.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="hidden md:flex items-center gap-2 px-2 text-xs font-medium">
              {connectionState === 'protected' ? (
                <>
                  <ShieldCheck className="h-4 w-4 text-[#00E5FF]" />
                  <span className="text-[#00E5FF] whitespace-nowrap">
                    Protected · {selectedServer.regionCode}
                  </span>
                </>
              ) : connectionState === 'connecting' ? (
                <span className="text-[#A78BFA] whitespace-nowrap">{t.connectingLabel}</span>
              ) : (
                <>
                  <ShieldAlert className="h-4 w-4 text-amber-400" />
                  <span className="text-amber-300 whitespace-nowrap">Unprotected</span>
                </>
              )}
            </div>

            {/* Contextual Connect button (always shown when off Connect tab) */}
            {activeTab !== 'connect' && (
              <button
                type="button"
                onClick={handleToggleConnection}
                className={`inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  connectionState === 'protected'
                    ? 'border border-[#00E5FF]/40 bg-[#00E5FF]/10 text-[#00E5FF]'
                    : 'bg-[#00E5FF] text-[#070B12] hover:bg-cyan-300'
                }`}
              >
                <Power className="h-3.5 w-3.5 shrink-0" />
                <span>
                  {connectionState === 'protected'
                    ? t.disconnectCta
                    : connectionState === 'connecting'
                      ? 'Cancel'
                      : t.connectCta}
                </span>
              </button>
            )}

            {/* Account button: hidden on small mobile when Connect button is already shown to keep header spacious */}
            {isSignedInVerified ? (
              <>
                <div className="relative">
                  <button
                    type="button"
                    aria-label="Notifications"
                    onClick={() => setNotifPopoverOpen((prev) => !prev)}
                    className="relative flex h-9 w-9 items-center justify-center rounded-lg border border-white/[0.08] bg-[#0E1420] text-slate-300 hover:border-[#00E5FF]/40 hover:text-[#00E5FF] transition-colors shrink-0"
                  >
                    <Bell className="h-4 w-4" />
                    {unreadNotificationsCount > 0 && (
                      <span className="absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#00E5FF] px-1 text-[10px] font-bold text-[#070B12] tabular-nums">
                        {unreadNotificationsCount > 9 ? '9+' : unreadNotificationsCount}
                      </span>
                    )}
                  </button>

                  {notifPopoverOpen && (
                    <div className="absolute right-0 mt-2 w-80 max-w-[90vw] rounded-2xl border border-white/10 bg-[#0E1420] shadow-2xl z-50 overflow-hidden">
                      <div className="flex items-center justify-between border-b border-white/[0.08] px-4 py-3">
                        <span className="text-xs font-semibold text-white">Notifications</span>
                        <div className="flex items-center gap-2">
                          {unreadNotificationsCount > 0 && (
                            <button
                              type="button"
                              onClick={() => void markAllNotificationsRead(myNotifications)}
                              className="text-[11px] text-[#00E5FF] hover:underline"
                            >
                              Mark all read
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setNotifPopoverOpen(false);
                              setActiveTab('account');
                            }}
                            className="text-[11px] text-slate-400 hover:text-white"
                          >
                            View all
                          </button>
                        </div>
                      </div>
                      {myNotifications.length === 0 ? (
                        <div className="p-4 text-center text-xs text-slate-400">
                          No notifications yet.
                        </div>
                      ) : (
                        <div className="max-h-64 overflow-y-auto divide-y divide-white/[0.06]">
                          {myNotifications.slice(0, 6).map((item) => (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => {
                                if (!item.read) void markNotificationRead(item.id, true);
                                setNotifPopoverOpen(false);
                                setActiveTab('account');
                              }}
                              className={`w-full px-4 py-3 text-left hover:bg-white/[0.03] ${
                                !item.read ? 'bg-[#00E5FF]/[0.04]' : ''
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2 text-xs font-medium text-white">
                                <span className="truncate">{item.title}</span>
                                {!item.read && <span className="h-1.5 w-1.5 rounded-full bg-[#00E5FF] shrink-0" />}
                              </div>
                              <p className="mt-0.5 text-[11px] text-slate-400 line-clamp-2">
                                {item.message}
                              </p>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setActiveTab(isAdmin ? 'admin' : 'account')}
                  className="hidden sm:inline-flex h-9 items-center gap-2 rounded-lg border border-white/[0.08] bg-[#0E1420] px-3 text-xs font-medium text-slate-200 hover:border-[#00E5FF]/40 whitespace-nowrap shrink-0"
                >
                  <span className="max-w-[120px] truncate">{accountDisplayLabel}</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => openAuth('login')}
                className={`${
                  activeTab === 'connect' ? 'inline-flex' : 'hidden sm:inline-flex'
                } h-9 items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#0E1420] px-3 text-xs font-medium text-slate-200 hover:border-[#00E5FF]/40 hover:text-[#00E5FF] whitespace-nowrap shrink-0`}
              >
                <LogIn className="h-3.5 w-3.5 shrink-0" />
                <span>Sign In</span>
              </button>
            )}

            <ActionMenu
              ariaLabel="Quick navigation and diagnostics menu"
              items={[
                ...(!isSignedInVerified
                  ? [
                      {
                        id: 'hdr-auth',
                        label: 'Sign In / Register',
                        icon: <LogIn className="h-3.5 w-3.5" />,
                        onSelect: () => openAuth('login'),
                      },
                    ]
                  : []),
                {
                  id: 'hdr-speed',
                  label: 'Open Speed Check Lab',
                  icon: <Gauge className="h-3.5 w-3.5" />,
                  onSelect: () => setActiveTab('speed'),
                },
                {
                  id: 'hdr-ip',
                  label: 'Current IP & Leak Details',
                  icon: <Fingerprint className="h-3.5 w-3.5" />,
                  onSelect: () => setActiveTab('ipcheck'),
                },
                {
                  id: 'hdr-apps',
                  label: 'TV, Mobile & Desktop Apps',
                  icon: <Tv className="h-3.5 w-3.5" />,
                  onSelect: () => setActiveTab('apps'),
                },
                {
                  id: 'hdr-refresh-ip',
                  label: 'Re-check Real IP',
                  icon: <RefreshCw className="h-3.5 w-3.5" />,
                  dividerBefore: true,
                  onSelect: () => void fetchRealIp(),
                },
                {
                  id: 'hdr-affiliate',
                  label: 'Affiliate & Refer Program',
                  icon: <Gift className="h-3.5 w-3.5" />,
                  onSelect: () => setActiveTab('affiliate'),
                },
                {
                  id: 'hdr-report',
                  label: 'Report an Issue',
                  icon: <LifeBuoy className="h-3.5 w-3.5" />,
                  onSelect: () => setActiveTab('support'),
                },
              ]}
            />
          </div>
        </header>

        <OfflineIndicator />

        <main
          dir={t.dir}
          className="flex-1 w-full max-w-6xl mx-auto px-3.5 sm:px-8 py-5 sm:py-7 pb-24 lg:pb-10 min-w-0 flex flex-col justify-between"
        >
          <div>
          {/* Workspace Quick-Find, Easy Mode & Guide Toolbar */}
          <div className="mb-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <button
              type="button"
              onClick={() => setQuickFindOpen(true)}
              className="flex h-10 w-full sm:max-w-sm items-center justify-between gap-2 rounded-xl border border-white/[0.08] bg-[#0E1420] px-3.5 text-xs text-slate-400 hover:border-[#00E5FF]/40 hover:text-slate-200 transition-colors"
            >
              <span className="flex items-center gap-2 min-w-0">
                <Search className="h-3.5 w-3.5 shrink-0 text-[#00E5FF]" />
                <span className="truncate">Find any country, tool, or setting...</span>
              </span>
              <span className="hidden md:inline font-mono text-[10.5px] text-slate-500 shrink-0">
                Ctrl+K
              </span>
            </button>

            <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
              <div
                className="inline-flex items-center rounded-xl border border-white/[0.08] bg-[#0E1420] p-1"
                role="tablist"
                aria-label="Interface simplicity mode"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={easyMode}
                  onClick={() => setEasyMode(true)}
                  className={`min-h-[32px] rounded-lg px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    easyMode ? 'bg-[#00E5FF] text-[#070B12] font-semibold' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Easy View
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={!easyMode}
                  onClick={() => setEasyMode(false)}
                  className={`min-h-[32px] rounded-lg px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    !easyMode ? 'bg-[#7C3AED] text-white font-semibold' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Full Controls
                </button>
              </div>

              <button
                type="button"
                onClick={() => setQuickHelpOpen(true)}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-white/[0.08] bg-[#0E1420] px-3 text-xs font-medium text-slate-200 hover:border-[#00E5FF]/40 hover:text-[#00E5FF] transition-colors whitespace-nowrap shrink-0"
              >
                <HelpCircle className="h-3.5 w-3.5 text-[#00E5FF]" />
                <span>Guide</span>
              </button>
            </div>
          </div>

          {proGateNotice && (
            <div
              role="status"
              className="mb-5 flex items-center justify-between gap-3 rounded-xl border border-[#7C3AED]/50 bg-[#7C3AED]/15 px-4 py-3 text-xs sm:text-sm text-slate-100"
            >
              <div className="flex items-center gap-2.5">
                <Lock className="h-4 w-4 shrink-0 text-[#C4B5FD]" />
                <span>{proGateNotice}</span>
              </div>
              <button
                type="button"
                onClick={() => setProGateNotice(null)}
                aria-label="Dismiss upgrade notice"
                className="text-slate-300 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            >
              {activeTab === 'connect' && (
                <ConnectScreen
                  connectionState={connectionState}
                  connectingStep={connectingStep}
                  elapsedSeconds={elapsedSeconds}
                  selectedServer={selectedServer}
                  entryServer={entryServer}
                  servers={servers}
                  quickServers={quickServers}
                  currentPlan={currentPlan}
                  activeAccessTier={connectionAccessTier}
                  maintenanceBanner={paymentConfig.maintenanceBanner}
                  securitySettings={securitySettings}
                  speedSnapshot={speedSnapshot}
                  realIpInfo={realIpInfo}
                  isFetchingIp={isFetchingIp}
                  mtuSize={mtuSize}
                  isSignedInVerified={isSignedInVerified}
                  userDisplayName={userDisplayName || currentUser?.email}
                  userUsername={userUsername}
                  activePreset={activePreset}
                  easyMode={easyMode}
                  showQuickStart={!quickStartDismissed}
                  onDismissQuickStart={() => setQuickStartDismissed(true)}
                  onToggleEasyMode={setEasyMode}
                  onSelectPreset={handleSelectPreset}
                  onToggleConnection={handleToggleConnection}
                  onToggleSetting={handleToggleSetting}
                  onSelectProtocol={handleSelectProtocol}
                  onChangeMtuSize={setMtuSize}
                  onRefreshRealIp={fetchRealIp}
                  onSelectServer={handleSelectServer}
                  onConnectNearestGeo={handleConnectNearestGeo}
                  onOpenServerDrawer={() => setServerDrawerOpen(true)}
                  onNavigate={setActiveTab}
                />
              )}

              {activeTab === 'servers' && (
                <ServersScreen
                  servers={servers}
                  selectedServerId={selectedServerId}
                  favoriteIds={favoriteIds}
                  currentPlan={currentPlan}
                  language={securitySettings.language}
                  realIpInfo={realIpInfo}
                  isRefreshingPing={isRefreshingPing}
                  connectionState={connectionState}
                  activeAccessTier={connectionAccessTier}
                  paymentConfig={paymentConfig}
                  isSignedInVerified={isSignedInVerified}
                  variant="page"
                  onSelectServer={handleSelectServer}
                  onToggleFavorite={handleToggleFavorite}
                  onRefreshLatency={handleRefreshLatency}
                  onRequireUpgrade={() => triggerProUpgradeFlow()}
                  onDisconnect={disconnectTunnel}
                  onActivateProPlan={handleActivateProFromServers}
                  onSubmitPaymentRequest={async (params) => {
                    if (!currentUser) return;
                    await createPaymentRequest({
                      user: currentUser,
                      ...params,
                    });
                  }}
                  onOpenAuth={() => openAuth('login')}
                />
              )}

              {activeTab === 'speed' && (
                <SpeedCheckScreen
                  connectionState={connectionState}
                  selectedServer={selectedServer}
                  securitySettings={securitySettings}
                  realIpInfo={realIpInfo}
                  speedLogs={mySpeedLogs}
                  isSignedInVerified={isSignedInVerified}
                  onSaveSpeedLog={async (result) => {
                    if (!currentUser) return;
                    await saveSpeedLog({
                      uid: currentUser.uid,
                      pingMs: result.pingMs,
                      jitterMs: result.jitterMs,
                      downloadMbps: result.downloadMbps,
                      uploadMbps: result.uploadMbps,
                      detectedIp: result.detectedIp,
                      vpnActive: connectionState === 'protected',
                      serverCode:
                        connectionState === 'protected' ? selectedServer.regionCode : 'DIRECT',
                    });
                  }}
                  onNavigate={setActiveTab}
                  onOpenAuth={() => openAuth('login')}
                />
              )}

              {activeTab === 'ipcheck' && (
                <IpDetailsScreen
                  connectionState={connectionState}
                  selectedServer={selectedServer}
                  servers={servers}
                  securitySettings={securitySettings}
                  realIpInfo={realIpInfo}
                  isFetchingIp={isFetchingIp}
                  dnsCheck={dnsCheck}
                  isCheckingDns={isCheckingDns}
                  dohEnabled={dohEnabled}
                  onRefreshRealIp={fetchRealIp}
                  onRunDnsCheck={runDnsCheck}
                  onToggleConnection={handleToggleConnection}
                  onSelectServer={handleSelectServer}
                  onToggleSetting={handleToggleSetting}
                  onEnableAllShields={() => {
                    handleUpdateAdvanced({
                      killSwitch: true,
                      webrtcShield: true,
                      ipv6LeakShield: true,
                      adTrackerBlocker: true,
                    });
                    setDohEnabled(true);
                  }}
                  onNavigate={setActiveTab}
                />
              )}

              {activeTab === 'apps' && (
                <AppsPlatformsScreen
                  selectedServer={selectedServer}
                  servers={servers}
                  securitySettings={securitySettings}
                  realIpInfo={realIpInfo}
                  mtuSize={mtuSize}
                  keepaliveSeconds={keepaliveSeconds}
                  onChangeMtuSize={setMtuSize}
                  onChangeKeepaliveSeconds={setKeepaliveSeconds}
                  onSelectProtocol={handleSelectProtocol}
                  onSelectServer={handleSelectServer}
                />
              )}

              {activeTab === 'security' && (
                <SecurityScreen
                  settings={securitySettings}
                  servers={servers}
                  mtuSize={mtuSize}
                  keepaliveSeconds={keepaliveSeconds}
                  lanBypass={lanBypass}
                  dohEnabled={dohEnabled}
                  vpnTransportMode={vpnTransportMode}
                  dnsCheck={dnsCheck}
                  isCheckingDns={isCheckingDns}
                  onChangeMtuSize={setMtuSize}
                  onChangeKeepaliveSeconds={setKeepaliveSeconds}
                  onToggleLanBypass={() => setLanBypass((v) => !v)}
                  onToggleDoh={() => setDohEnabled((v) => !v)}
                  onChangeVpnTransportMode={setVpnTransportMode}
                  onRunDnsCheck={runDnsCheck}
                  onToggleSetting={handleToggleSetting}
                  onSelectProtocol={handleSelectProtocol}
                  onUpdateAdvanced={handleUpdateAdvanced}
                  onOpenLegal={setLegalModalDoc}
                />
              )}

              {activeTab === 'affiliate' && (
                <AffiliateScreen
                  affiliateConfig={affiliateConfig}
                  isSignedInVerified={isSignedInVerified}
                  userDisplayName={userDisplayName || currentUser?.displayName || null}
                  userUsername={userUsername}
                  userEmail={currentUser?.email || null}
                  myPartner={myAffiliatePartner}
                  myReferrals={myReferrals}
                  myInboundReferral={myInboundReferral}
                  myPayouts={myAffiliatePayouts}
                  onJoinAffiliate={async (params) => {
                    if (!currentUser) return;
                    await applyOrJoinAffiliateProgram({
                      user: currentUser,
                      displayName:
                        userDisplayName || currentUser.displayName || currentUser.email || 'Member',
                      username: userUsername || undefined,
                      ...params,
                    });
                  }}
                  onUpdatePartnerPrefs={async (params) => {
                    if (!currentUser) return;
                    await updateMyAffiliatePartnerPrefs(currentUser.uid, params);
                  }}
                  onClaimReferralCode={async (code) => {
                    if (!currentUser) return null;
                    return claimReferralInvite({ user: currentUser, rawCode: code });
                  }}
                  onRequestPayout={async (params) => {
                    if (!currentUser) return;
                    await createAffiliatePayout({ user: currentUser, ...params });
                  }}
                  onOpenAuth={(mode) => openAuth(mode || 'register')}
                />
              )}

              {activeTab === 'support' && (
                <SupportScreen
                  isSignedInVerified={isSignedInVerified}
                  reports={myReports}
                  selectedServer={selectedServer}
                  securitySettings={securitySettings}
                  connectionState={connectionState}
                  realIpInfo={realIpInfo}
                  onSubmitReport={async (payload) => {
                    if (!currentUser) return;
                    await createIssueReport({
                      user: currentUser,
                      category: payload.category,
                      severity: payload.severity,
                      subject: payload.subject,
                      description: payload.description,
                      serverCode: payload.attachDiagnostics ? selectedServer.regionCode : '',
                      protocol: payload.attachDiagnostics ? securitySettings.protocol : '',
                      detectedIp: payload.attachDiagnostics
                        ? realIpInfo?.detectedIp || 'Unknown'
                        : '',
                    });
                  }}
                  onOpenAuth={() => openAuth('login')}
                />
              )}

              {activeTab === 'plans' && (
                <PlansScreen
                  currentPlan={currentPlan}
                  billingCycle={billingCycle}
                  userUid={currentUser?.uid || null}
                  userEmail={currentUser?.email || null}
                  userName={userDisplayName || currentUser?.displayName || null}
                  username={userUsername}
                  isSignedInVerified={isSignedInVerified}
                  isAdmin={isAdmin}
                  paymentConfig={paymentConfig}
                  myPaymentRequests={myPaymentRequests}
                  upgradePromptTrigger={upgradePromptTrigger}
                  onChangeBillingCycle={setBillingCycle}
                  onUpdatePlan={handleUpdatePlan}
                  onSaveProfileIdentity={handleSaveProfileIdentity}
                  onSendPasswordReset={handleSendPasswordReset}
                  onSubmitPaymentRequest={async (params) => {
                    if (!currentUser) return;
                    await createPaymentRequest({
                      user: currentUser,
                      ...params,
                    });
                  }}
                  onOpenAuth={() => openAuth('login')}
                  onNavigateAffiliate={() => setActiveTab('affiliate')}
                  onSignOut={handleSignOut}
                />
              )}

              {activeTab === 'account' && (
                <AccountDevicesScreen
                  currentUser={isSignedInVerified ? currentUser : null}
                  displayName={userDisplayName || currentUser?.displayName || null}
                  username={userUsername}
                  currentPlan={currentPlan}
                  isAdmin={isAdmin}
                  realIpInfo={realIpInfo}
                  devices={myDevices}
                  notifications={myNotifications}
                  paymentRequests={myPaymentRequests}
                  onOpenAuth={(mode) => openAuth(mode || 'login')}
                  onNavigate={setActiveTab}
                  onUpdateDisplayName={async (name) => {
                    if (!currentUser) return;
                    const cleanName = name.trim().slice(0, 80);
                    if (!cleanName) return;
                    await updateProfile(currentUser, { displayName: cleanName });
                    await updateUserProfileFields(currentUser.uid, { displayName: cleanName });
                    setUserDisplayName(cleanName);
                  }}
                  onClaimUsername={async (nextHandle) => {
                    if (!currentUser) return;
                    const claimed = await claimUsername(
                      currentUser.uid,
                      nextHandle,
                      userUsername || undefined
                    );
                    setUserUsername(claimed);
                  }}
                  onRegisterDevice={async (params) => {
                    if (!currentUser) return;
                    await registerUserDevice({ user: currentUser, ...params });
                  }}
                  onUpdateDevice={updateUserDevice}
                  onDeleteDevice={deleteUserDevice}
                  onMarkNotificationRead={(id) => markNotificationRead(id, true)}
                  onMarkAllNotificationsRead={() => markAllNotificationsRead(myNotifications)}
                  onDeleteNotification={deleteUserNotification}
                />
              )}

              {activeTab === 'admin' && isAdmin && currentUser && (
                <AdminPanelScreen
                  currentUserUid={currentUser.uid}
                  servers={servers}
                  reports={allReports}
                  users={allUsers}
                  adminRoles={adminRoles}
                  paymentConfig={paymentConfig}
                  paymentRequests={allPaymentRequests}
                  affiliateConfig={affiliateConfig}
                  affiliatePartners={allAffiliatePartners}
                  referrals={allReferrals}
                  affiliatePayouts={allAffiliatePayouts}
                  promoCoupons={allPromoCoupons}
                  auditLogs={adminAuditLogs}
                  onSeedServers={async (forceMerge) => {
                    await seedDefaultServers(forceMerge);
                    await recordAdminAuditLog({
                      admin: currentUser,
                      action: 'SEED_SERVERS',
                      targetType: 'servers',
                      targetId: 'fleet',
                      summary: 'Published default global server fleet to Firestore.',
                    });
                  }}
                  onUpsertServer={async (srv) => {
                    await upsertServer(srv);
                    await recordAdminAuditLog({
                      admin: currentUser,
                      action: 'UPSERT_SERVER',
                      targetType: 'server',
                      targetId: srv.id,
                      summary: `Updated node ${srv.country} (${srv.regionCode}) [${srv.tier}/${srv.status}].`,
                    });
                  }}
                  onDeleteServer={async (serverId) => {
                    await deleteServerById(serverId);
                    await recordAdminAuditLog({
                      admin: currentUser,
                      action: 'DELETE_SERVER',
                      targetType: 'server',
                      targetId: serverId,
                      summary: `Deleted server node ${serverId}.`,
                    });
                  }}
                  onUpdateReport={async (reportId, updates) => {
                    await adminUpdateIssueReport(reportId, updates);
                    const targetReport = allReports.find((r) => r.id === reportId);
                    if (targetReport) {
                      await createUserNotification({
                        userId: targetReport.userId,
                        title: `Ticket Updated: ${targetReport.subject}`,
                        message: updates.adminResponse || `Ticket status changed to ${updates.status}.`,
                        kind: 'support',
                      });
                    }
                    await recordAdminAuditLog({
                      admin: currentUser,
                      action: 'UPDATE_TICKET',
                      targetType: 'issueReport',
                      targetId: reportId,
                      summary: `Set ticket status=${updates.status}.`,
                    });
                  }}
                  onDeleteReport={async (reportId) => {
                    await deleteIssueReport(reportId);
                    await recordAdminAuditLog({
                      admin: currentUser,
                      action: 'DELETE_TICKET',
                      targetType: 'issueReport',
                      targetId: reportId,
                      summary: `Removed issue ticket ${reportId}.`,
                    });
                  }}
                  onUpdateUser={async (uid, updates) => {
                    await adminUpdateUser(uid, updates);
                    await createUserNotification({
                      userId: uid,
                      title: 'Account Subscription / Status Updated',
                      message: `Your account is now on ${updates.plan.toUpperCase()} (${updates.accountStatus}).`,
                      kind: 'system',
                    });
                    await recordAdminAuditLog({
                      admin: currentUser,
                      action: 'UPDATE_USER',
                      targetType: 'user',
                      targetId: uid,
                      summary: `Updated user plan=${updates.plan}, status=${updates.accountStatus}.`,
                    });
                  }}
                  onGrantAdmin={async (uid, email) => {
                    await grantAdminRole(uid, email, currentUser.uid);
                    await recordAdminAuditLog({
                      admin: currentUser,
                      action: 'GRANT_ADMIN',
                      targetType: 'admin',
                      targetId: uid,
                      summary: `Granted admin access to ${email}.`,
                    });
                  }}
                  onRevokeAdmin={async (uid) => {
                    await revokeAdminRole(uid);
                    await recordAdminAuditLog({
                      admin: currentUser,
                      action: 'REVOKE_ADMIN',
                      targetType: 'admin',
                      targetId: uid,
                      summary: `Revoked admin access for UID ${uid}.`,
                    });
                  }}
                  onSavePaymentConfig={async (cfg) => {
                    await savePaymentConfig(cfg);
                    await recordAdminAuditLog({
                      admin: currentUser,
                      action: 'SAVE_PAYMENT_CONFIG',
                      targetType: 'appConfig',
                      targetId: 'payments',
                      summary: `Updated payment gateways (Card=${cfg.cardEnabled}, Crypto=${cfg.cryptoEnabled}, Manual=${cfg.manualEnabled}).`,
                    });
                  }}
                  onResolvePaymentRequest={async (req, decision, adminNote) => {
                    await adminResolvePaymentRequest(req, decision, adminNote);
                    await createUserNotification({
                      userId: req.userId,
                      title:
                        decision === 'approved'
                          ? 'ZenoPass Pro Activated!'
                          : 'Payment Proof Declined',
                      message:
                        adminNote ||
                        (decision === 'approved'
                          ? `Your ${req.assetLabel} payment ($${req.amountUsd.toFixed(2)}) was approved.`
                          : `Your ${req.assetLabel} payment proof was declined.`),
                      kind: 'payment',
                    });
                    await recordAdminAuditLog({
                      admin: currentUser,
                      action: 'RESOLVE_PAYMENT',
                      targetType: 'paymentRequest',
                      targetId: req.id,
                      summary: `${decision.toUpperCase()} payment $${req.amountUsd.toFixed(2)} for ${req.userEmail}.`,
                    });
                  }}
                  onSaveAffiliateConfig={async (cfg) => {
                    await saveAffiliateConfig(cfg);
                    await recordAdminAuditLog({
                      admin: currentUser,
                      action: 'SAVE_AFFILIATE_CONFIG',
                      targetType: 'affiliateConfig',
                      targetId: 'settings',
                      summary: `Updated affiliate config (enabled=${cfg.programEnabled}, mode=${cfg.approvalMode}).`,
                    });
                  }}
                  onResolveAffiliatePartner={async (uid, decision, adminNote) => {
                    await adminResolveAffiliatePartner(uid, decision, adminNote);
                    await createUserNotification({
                      userId: uid,
                      title: `Affiliate Partner ${decision === 'approved' ? 'Approved' : 'Updated'}`,
                      message: adminNote || `Your affiliate partner status is now ${decision}.`,
                      kind: 'affiliate',
                    });
                    await recordAdminAuditLog({
                      admin: currentUser,
                      action: 'RESOLVE_AFFILIATE',
                      targetType: 'affiliatePartner',
                      targetId: uid,
                      summary: `Marked partner ${uid} as ${decision}.`,
                    });
                  }}
                  onResolveReferral={async (referralId, decision, adminNote) => {
                    await adminResolveReferral(referralId, decision, adminNote);
                    await recordAdminAuditLog({
                      admin: currentUser,
                      action: 'RESOLVE_REFERRAL',
                      targetType: 'referral',
                      targetId: referralId,
                      summary: `Marked referral ${referralId} as ${decision}.`,
                    });
                  }}
                  onResolveAffiliatePayout={async (payoutId, decision, adminNote) => {
                    await adminResolveAffiliatePayout(payoutId, decision, adminNote);
                    const payout = allAffiliatePayouts.find((p) => p.id === payoutId);
                    if (payout) {
                      await createUserNotification({
                        userId: payout.userId,
                        title: `Affiliate Payout ${decision === 'approved' ? 'Sent' : 'Declined'}`,
                        message: adminNote || `Your $${payout.amountUsd.toFixed(2)} payout request was ${decision}.`,
                        kind: 'affiliate',
                      });
                    }
                    await recordAdminAuditLog({
                      admin: currentUser,
                      action: 'RESOLVE_PAYOUT',
                      targetType: 'affiliatePayout',
                      targetId: payoutId,
                      summary: `Marked affiliate payout ${payoutId} as ${decision}.`,
                    });
                  }}
                  onUpsertCoupon={async (params) => {
                    await upsertPromoCoupon(params);
                    await recordAdminAuditLog({
                      admin: currentUser,
                      action: 'UPSERT_COUPON',
                      targetType: 'promoCoupon',
                      targetId: params.code,
                      summary: `Saved coupon ${params.code} (-${params.discountPercent}%, active=${params.active}).`,
                    });
                  }}
                  onDeleteCoupon={async (code) => {
                    await deletePromoCoupon(code);
                    await recordAdminAuditLog({
                      admin: currentUser,
                      action: 'DELETE_COUPON',
                      targetType: 'promoCoupon',
                      targetId: code,
                      summary: `Deleted promo coupon ${code}.`,
                    });
                  }}
                  onSendUserNotification={async (params) => {
                    await createUserNotification(params);
                    await recordAdminAuditLog({
                      admin: currentUser,
                      action: 'SEND_NOTIFICATION',
                      targetType: 'notification',
                      targetId: params.userId,
                      summary: `Sent "${params.title}" (${params.kind}) to ${params.userId}.`,
                    });
                  }}
                />
              )}
            </motion.div>
          </AnimatePresence>
          </div>

          <footer className="mt-10 pt-5 border-t border-white/[0.06] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-500">
            <div className="flex items-center gap-2">
              <span className="font-medium text-slate-400">ZenoPass</span>
              <span aria-hidden="true">·</span>
              <span>Zero-Logs Encrypted Tunnel Network</span>
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
              <button
                type="button"
                onClick={() => setActiveTab('apps')}
                className="hover:text-slate-300 transition-colors"
              >
                Apps &amp; TV
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('support')}
                className="hover:text-slate-300 transition-colors"
              >
                Support
              </button>
              <button
                type="button"
                onClick={() => setLegalModalDoc('privacy')}
                className="hover:text-slate-300 transition-colors"
              >
                Privacy Policy
              </button>
              <button
                type="button"
                onClick={() => setLegalModalDoc('terms')}
                className="hover:text-slate-300 transition-colors"
              >
                Terms of Service
              </button>
            </div>
          </footer>
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-30 grid h-16 pb-safe grid-cols-5 border-t border-white/[0.08] bg-[#070B12]/95 backdrop-blur-xl"
      >
        {(
          [
            { id: 'connect' as NavTab, label: t.nav.connect.mobileLabel },
            { id: 'servers' as NavTab, label: t.nav.servers.mobileLabel },
            { id: 'speed' as NavTab, label: t.nav.speed.mobileLabel },
            { id: 'ipcheck' as NavTab, label: t.nav.ipcheck.mobileLabel },
          ] as const
        ).map((item) => {
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setMobileMoreOpen(false);
                setActiveTab(item.id);
              }}
              className={`relative flex flex-col items-center justify-center gap-1 min-h-[44px] px-1 transition-colors ${
                active ? 'text-[#00E5FF]' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {active && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 h-0.5 w-7 rounded-full bg-[#00E5FF]"
                />
              )}
              {navIcon(item.id, active, 'h-5 w-5')}
              <span className="text-[10.5px] font-medium leading-none tracking-tight whitespace-nowrap truncate max-w-full">
                {item.label}
              </span>
            </button>
          );
        })}

        <button
          type="button"
          onClick={() => setMobileMoreOpen((prev) => !prev)}
          className={`relative flex flex-col items-center justify-center gap-1 min-h-[44px] px-1 transition-colors ${
            mobileMoreOpen ||
            activeTab === 'apps' ||
            activeTab === 'security' ||
            activeTab === 'account' ||
            activeTab === 'affiliate' ||
            activeTab === 'support' ||
            activeTab === 'plans' ||
            activeTab === 'admin'
              ? 'text-[#00E5FF]'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <Menu className="h-5 w-5" />
          <span className="text-[10.5px] font-medium leading-none tracking-tight whitespace-nowrap">
            {t.moreLabel}
          </span>
        </button>
      </nav>

      {/* Left Slide-Out Navigation Drawer (Mobile Slide Menu) */}
      <AnimatePresence>
        {slideMenuOpen && (
          <div className="lg:hidden fixed inset-0 z-50 flex" role="dialog" aria-modal="true">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              className="fixed inset-0 bg-black/75 backdrop-blur-sm"
              onClick={() => setSlideMenuOpen(false)}
            />

            <motion.aside
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="relative z-10 flex h-full w-72 max-w-[82vw] flex-col border-r border-white/[0.08] bg-[#0B101B] shadow-2xl"
            >
              <div className="flex h-16 items-center justify-between border-b border-white/[0.08] px-5">
                <div className="flex items-center gap-2.5">
                  <ZenoEmblem size={28} active={connectionState === 'protected'} />
                  <div>
                    <div className="font-display text-base font-bold text-white leading-none">
                      ZenoPass
                    </div>
                    <div className="mt-0.5 text-[10px] uppercase tracking-wider text-slate-500">
                      {t.tagline}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSlideMenuOpen(false)}
                  aria-label="Close slide menu"
                  className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/10 text-slate-300"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
                {navGroups.map((group) => (
                  <div key={group.title}>
                    <div className="px-3 mb-1.5 text-[10.5px] font-semibold uppercase tracking-wider text-slate-500">
                      {group.title}
                    </div>
                    <div className="space-y-0.5">
                      {group.items.map((item) => {
                        const active = activeTab === item.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => {
                              setActiveTab(item.id);
                              setSlideMenuOpen(false);
                            }}
                            className={`flex w-full min-h-[44px] items-center gap-3 rounded-lg px-3.5 py-2 text-left transition-colors ${
                              active
                                ? 'bg-[#00E5FF]/10 text-white font-medium'
                                : 'text-slate-300 hover:bg-white/[0.04]'
                            }`}
                          >
                            {navIcon(item.id, active, 'h-4 w-4')}
                            <span className="text-sm">{item.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}

                <div className="pt-3 border-t border-white/[0.07] px-1">
                  <label
                    htmlFor="drawer-lang"
                    className="flex items-center gap-1.5 text-xs font-medium text-slate-400 mb-1.5"
                  >
                    <Languages className="h-3.5 w-3.5 text-[#00E5FF]" />
                    <span>Language</span>
                  </label>
                  <select
                    id="drawer-lang"
                    value={securitySettings.language}
                    onChange={(e) => handleChangeLanguage(e.target.value as SupportedLanguage)}
                    className="zeno-select h-10 w-full rounded-xl border border-white/10 bg-[#0E1420] px-3 text-xs text-white"
                  >
                    {LANGUAGE_OPTIONS.map((lang) => (
                      <option key={lang.code} value={lang.code}>
                        {lang.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="border-t border-white/[0.08] p-4">
                {isSignedInVerified ? (
                  <div className="rounded-xl border border-white/[0.07] bg-[#0E1420] p-3 text-xs text-slate-300 space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-white truncate">{accountDisplayLabel}</span>
                      <span className="text-[#00E5FF] font-semibold">
                        {currentPlan === 'pro' ? 'Pro' : 'Free'}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400 truncate">{currentUser?.email}</div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setSlideMenuOpen(false);
                      openAuth('login');
                    }}
                    className="w-full min-h-[44px] rounded-xl bg-gradient-to-r from-[#00E5FF] to-[#7C3AED] px-4 text-xs font-semibold text-[#070B12]"
                  >
                    {t.signInRegister}
                  </button>
                )}
              </div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Mobile More Menu Sheet */}
      {mobileMoreOpen && (
        <div
          className="lg:hidden fixed inset-0 z-40 flex items-end bg-black/70 backdrop-blur-sm"
          onClick={() => setMobileMoreOpen(false)}
        >
          <div
            className="w-full max-h-[85vh] overflow-y-auto rounded-t-3xl border-t border-white/10 bg-[#0E1420] px-5 pt-3 pb-8 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1 rounded-full bg-white/20 mx-auto" aria-hidden="true" />
            <div className="flex items-center justify-between pb-2 border-b border-white/[0.07]">
              <span className="font-display text-base font-semibold text-white">
                ZenoPass Menu
              </span>
              <button
                type="button"
                onClick={() => setMobileMoreOpen(false)}
                aria-label="Close more menu"
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 text-slate-300"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="divide-y divide-white/[0.06] rounded-2xl border border-white/[0.07] bg-[#090D16] overflow-hidden">
              {(
                [
                  { id: 'apps' as NavTab, label: t.nav.apps.label, icon: <Tv className="h-4 w-4 text-[#00E5FF]" /> },
                  { id: 'security' as NavTab, label: t.nav.security.label, icon: <SlidersHorizontal className="h-4 w-4 text-[#00E5FF]" /> },
                  { id: 'account' as NavTab, label: t.nav.account.label, icon: <UserIcon className="h-4 w-4 text-[#00E5FF]" /> },
                  { id: 'plans' as NavTab, label: t.nav.plans.label, icon: <CreditCard className="h-4 w-4 text-[#A78BFA]" /> },
                  { id: 'affiliate' as NavTab, label: t.nav.affiliate.label, icon: <Gift className="h-4 w-4 text-[#A78BFA]" /> },
                  { id: 'support' as NavTab, label: t.nav.support.label, icon: <LifeBuoy className="h-4 w-4 text-[#00E5FF]" /> },
                  ...(isAdmin
                    ? [
                        {
                          id: 'admin' as NavTab,
                          label: t.nav.admin.label,
                          icon: <Terminal className="h-4 w-4 text-[#00E5FF]" />,
                        },
                      ]
                    : []),
                ]
              ).map((row) => (
                <button
                  key={row.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(row.id);
                    setMobileMoreOpen(false);
                  }}
                  className="flex w-full min-h-[50px] items-center justify-between px-4 text-sm font-medium text-white hover:bg-white/[0.03]"
                >
                  <span className="flex items-center gap-3">
                    {row.icon}
                    <span>{row.label}</span>
                  </span>
                  <ChevronRight className="h-4 w-4 text-slate-500" />
                </button>
              ))}
            </div>

            <div className="rounded-2xl border border-white/[0.07] bg-[#090D16] p-3.5 space-y-2">
              <label
                htmlFor="mobile-more-lang"
                className="flex items-center gap-1.5 text-xs font-medium text-slate-300"
              >
                <Languages className="h-3.5 w-3.5 text-[#00E5FF]" />
                <span>Language (15 Languages)</span>
              </label>
              <select
                id="mobile-more-lang"
                value={securitySettings.language}
                onChange={(e) => handleChangeLanguage(e.target.value as SupportedLanguage)}
                className="zeno-select h-10 w-full rounded-xl border border-white/10 bg-[#0E1420] px-3 text-xs text-white"
              >
                {LANGUAGE_OPTIONS.map((lang) => (
                  <option key={lang.code} value={lang.code}>
                    {lang.label}
                  </option>
                ))}
              </select>
            </div>

            {!isSignedInVerified && (
              <button
                type="button"
                onClick={() => {
                  setMobileMoreOpen(false);
                  openAuth('login');
                }}
                className="flex w-full min-h-[46px] items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#00E5FF] to-[#7C3AED] px-4 text-sm font-semibold text-[#070B12]"
              >
                <LogIn className="h-4 w-4" />
                <span>{t.signInRegister}</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Slide-Over Quick Server Drawer */}
      <AnimatePresence>
        {serverDrawerOpen && (
          <div className="fixed inset-0 z-40 flex justify-end" role="dialog" aria-modal="true">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              className="fixed inset-0 bg-black/70 backdrop-blur-sm"
              onClick={() => setServerDrawerOpen(false)}
            />

            <motion.div
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="relative z-10 h-full w-full max-w-2xl border-l border-white/10 bg-[#070B12] shadow-2xl"
            >
              <ServersScreen
                servers={servers}
                selectedServerId={selectedServerId}
                favoriteIds={favoriteIds}
                currentPlan={currentPlan}
                language={securitySettings.language}
                realIpInfo={realIpInfo}
                isRefreshingPing={isRefreshingPing}
                connectionState={connectionState}
                activeAccessTier={connectionAccessTier}
                paymentConfig={paymentConfig}
                isSignedInVerified={isSignedInVerified}
                variant="drawer"
                onSelectServer={handleSelectServer}
                onToggleFavorite={handleToggleFavorite}
                onRefreshLatency={handleRefreshLatency}
                onRequireUpgrade={() => triggerProUpgradeFlow()}
                onDisconnect={disconnectTunnel}
                onActivateProPlan={handleActivateProFromServers}
                onSubmitPaymentRequest={async (params) => {
                  if (!currentUser) return;
                  await createPaymentRequest({
                    user: currentUser,
                    ...params,
                  });
                }}
                onOpenAuth={() => openAuth('login')}
                onCloseDrawer={() => setServerDrawerOpen(false)}
              />
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Authentication Modal */}
      <AuthModal
        open={authModalOpen}
        initialMode={authInitialMode}
        currentUser={currentUser}
        affiliateEnabled={affiliateConfig.programEnabled}
        onClose={() => setAuthModalOpen(false)}
        onAuthSuccess={handleAuthSuccess}
      />

      {/* Cross-Device Direct Email Link Confirmation Modal */}
      {emailLinkConfirmOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm rounded-2xl border border-white/10 bg-[#0E1420] p-6 space-y-4 shadow-2xl">
            <h3 className="font-display text-base font-bold text-white">
              Confirm Your Email Address
            </h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              To complete your Direct Email Link sign-in safely on this browser, confirm the email
              address where you received the link.
            </p>
            {emailLinkError && (
              <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 p-3 text-xs text-rose-200">
                {emailLinkError}
              </div>
            )}
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setEmailLinkError(null);
                try {
                  await signInWithEmailLink(auth, emailLinkInput.trim(), window.location.href);
                  window.history.replaceState({}, '', window.location.pathname);
                  setEmailLinkConfirmOpen(false);
                } catch (err) {
                  setEmailLinkError(
                    err instanceof Error ? err.message : 'Unable to complete email sign-in.'
                  );
                }
              }}
              className="space-y-3"
            >
              <input
                type="email"
                required
                value={emailLinkInput}
                onChange={(e) => setEmailLinkInput(e.target.value)}
                placeholder="you@example.com"
                className="h-11 w-full rounded-xl border border-white/10 bg-[#090D16] px-3 text-sm text-white"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    window.history.replaceState({}, '', window.location.pathname);
                    setEmailLinkConfirmOpen(false);
                  }}
                  className="min-h-[40px] rounded-xl border border-white/10 px-4 text-xs text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-[40px] rounded-xl bg-[#00E5FF] px-4 text-xs font-semibold text-[#0A0E17]"
                >
                  Complete Sign-In
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Quick Find Global Jump Modal (Ctrl+K) */}
      <QuickFindModal
        open={quickFindOpen}
        onClose={() => setQuickFindOpen(false)}
        servers={servers}
        currentPlan={currentPlan}
        connectionState={connectionState}
        securitySettings={securitySettings}
        isAdmin={isAdmin}
        onSelectServerAndGo={(srv) => {
          handleSelectServer(srv);
          setActiveTab('connect');
        }}
        onNavigate={setActiveTab}
        onToggleConnection={handleToggleConnection}
        onConnectFastest={() => {
          handleConnectNearestGeo();
          setActiveTab('connect');
        }}
        onApplyRecommendedSafety={() => {
          handleUpdateAdvanced({
            killSwitch: true,
            autoConnectUntrustedWifi: true,
            adTrackerBlocker: true,
            webrtcShield: true,
            ipv6LeakShield: true,
            protocol: 'WireGuard',
            dnsProvider: 'zeno',
          });
        }}
        onChangeLanguage={handleChangeLanguage}
        onOpenHelp={() => setQuickHelpOpen(true)}
      />

      {/* Beginner Friendly Easy Guide Modal */}
      <QuickHelpModal
        open={quickHelpOpen}
        onClose={() => setQuickHelpOpen(false)}
        onNavigate={setActiveTab}
        onConnectFastest={() => {
          handleConnectNearestGeo();
          setActiveTab('connect');
        }}
        onEnableEasyMode={() => {
          setEasyMode(true);
          setQuickStartDismissed(false);
          setActiveTab('connect');
        }}
      />

      {/* Privacy Policy & Terms of Service Modal */}
      <LegalModal docType={legalModalDoc} onClose={() => setLegalModalDoc(null)} />
    </div>
  );
}
