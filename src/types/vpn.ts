export type ConnectionState = 'disconnected' | 'connecting' | 'protected';

export type VpnProtocol = 'WireGuard' | 'OpenVPN' | 'ZenoStealth';

export type ServerCategory = 'all' | 'fast' | 'streaming' | 'gaming' | 'multihop';

export type ServerContinent = 'Americas' | 'Europe' | 'Middle East & Africa' | 'Asia-Pacific';

export type NavTab =
  | 'connect'
  | 'servers'
  | 'speed'
  | 'ipcheck'
  | 'apps'
  | 'security'
  | 'affiliate'
  | 'support'
  | 'plans'
  | 'account'
  | 'admin';

export type ConnectionPreset = 'balanced' | 'streaming' | 'gaming' | 'stealth';

export type BillingCycle = 'monthly' | 'yearly';

export type AccountPlan = 'freemium' | 'pro';

export type LegalDocType = 'privacy' | 'terms' | null;

export type DnsProvider = 'zeno' | 'quad9' | 'cloudflare' | 'adguard' | 'custom';

export type VpnTransportMode = 'auto' | 'udp-51820' | 'tcp-443';

export type SplitTunnelMode = 'off' | 'bypass' | 'only';

export type SupportedLanguage =
  | 'en'
  | 'es'
  | 'fr'
  | 'de'
  | 'ar'
  | 'ja'
  | 'zh'
  | 'pt'
  | 'hi'
  | 'ko'
  | 'tr'
  | 'ru'
  | 'it'
  | 'id'
  | 'ur';

export type IssueCategory =
  | 'connection'
  | 'speed'
  | 'streaming'
  | 'leak'
  | 'billing'
  | 'bug';

export type IssueSeverity = 'low' | 'medium' | 'high' | 'critical';

export type IssueStatus = 'open' | 'investigating' | 'resolved';

export type PaymentMethodType = 'card' | 'wallet' | 'crypto' | 'manual';

export type PaymentRequestStatus = 'pending' | 'approved' | 'rejected';

export interface VpnServer {
  id: string;
  country: string;
  city: string;
  regionCode: string;
  continent?: ServerContinent;
  flag: string;
  pingMs: number;
  loadPercent: number;
  maskedIp: string;
  tags: Array<'fast' | 'streaming' | 'gaming' | 'multihop'>;
  tier: 'free' | 'pro';
  bandwidthGbps: number;
  status: 'online' | 'maintenance';
  multiHopSupported: boolean;
}

export interface SecuritySettings {
  killSwitch: boolean;
  autoConnectUntrustedWifi: boolean;
  trustedNetworks?: string[];
  adTrackerBlocker: boolean;
  webrtcShield: boolean;
  ipv6LeakShield: boolean;
  multiHopEnabled: boolean;
  multiHopEntryId: string;
  protocol: VpnProtocol;
  dnsProvider: DnsProvider;
  customDnsIp: string;
  splitTunnelMode: SplitTunnelMode;
  splitTunnelDomains: string[];
  language: SupportedLanguage;
}

export interface SpeedSnapshot {
  downloadMbps: number;
  uploadMbps: number;
  sessionMb: number;
  history: number[];
}

export interface RealIpInfo {
  detectedIp: string;
  ipVersion: 'IPv4' | 'IPv6';
  tlsEncrypted: boolean;
  httpVersion: string;
  host: string;
  acceptLanguage?: string;
  forwardedChainLength?: number;
  deviceHint?: string;
  proxyHeaderDetected?: boolean;
  city?: string;
  country?: string;
  countryCode?: string;
  isp?: string;
  asn?: string;
  timezone?: string;
  isLocalNetwork?: boolean;
  timestamp: string;
}

export interface DnsCheckResult {
  resolvers: string[];
  sampleDomain: string;
  lookupMs: number;
  resolvedIps: string[];
  ipv6Reachable: boolean;
  dohReady: boolean;
  dnssecSupported: boolean;
  checkedAt: string;
}

export interface UserProfileRecord {
  uid: string;
  displayName: string;
  username?: string;
  email: string;
  plan: AccountPlan;
  accountStatus: 'active' | 'suspended';
  preferredProtocol: VpnProtocol;
  preferredServerId: string;
  killSwitch: boolean;
  autoConnectUntrustedWifi: boolean;
  adTrackerBlocker: boolean;
  webrtcShield: boolean;
  ipv6LeakShield: boolean;
  multiHopEnabled: boolean;
  multiHopEntryId: string;
  dnsProvider: DnsProvider;
  customDnsIp: string;
  splitTunnelMode: SplitTunnelMode;
  splitTunnelDomains: string[];
  trustedNetworks?: string[];
  language: SupportedLanguage;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface IssueReportRecord {
  id: string;
  userId: string;
  userEmail: string;
  category: IssueCategory;
  severity: IssueSeverity;
  subject: string;
  description: string;
  serverCode: string;
  protocol: string;
  detectedIp: string;
  status: IssueStatus;
  adminResponse: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SpeedLogRecord {
  id: string;
  userId: string;
  pingMs: number;
  jitterMs: number;
  downloadMbps: number;
  uploadMbps: number;
  detectedIp: string;
  vpnActive: boolean;
  serverCode: string;
  createdAt?: unknown;
}

export interface AdminRoleRecord {
  uid: string;
  email: string;
  grantedBy: string;
  createdAt?: unknown;
}

export interface PaymentConfig {
  id: string;
  cardEnabled: boolean;
  walletEnabled: boolean;
  cryptoEnabled: boolean;
  manualEnabled: boolean;
  btcAddress: string;
  ethAddress: string;
  usdtTrc20Address: string;
  manualInstructions: string;
  monthlyPriceUsd: number;
  yearlyPriceUsd: number;
  maintenanceBanner: string;
  freeUserSpeedCapMbps: number;
  updatedAt?: unknown;
}

export interface PaymentRequestRecord {
  id: string;
  userId: string;
  userEmail: string;
  method: 'crypto' | 'manual';
  assetLabel: string;
  billingCycle: BillingCycle;
  amountUsd: number;
  transactionRef: string;
  note: string;
  status: PaymentRequestStatus;
  adminNote: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type AffiliateApprovalMode = 'automatic' | 'manual';

export type AffiliateStatus = 'pending' | 'approved' | 'rejected';

export type AffiliatePayoutMethod = 'crypto' | 'manual' | 'credit';

export interface AffiliateConfig {
  id: string;
  programEnabled: boolean;
  approvalMode: AffiliateApprovalMode;
  commissionPercent: number;
  rewardPerReferralUsd: number;
  signupBonusDays: number;
  minPayoutUsd: number;
  termsSummary: string;
  updatedAt?: unknown;
}

export interface AffiliatePartnerRecord {
  uid: string;
  displayName: string;
  username: string;
  email: string;
  referralCode: string;
  status: AffiliateStatus;
  approvalType: AffiliateApprovalMode;
  payoutMethod: AffiliatePayoutMethod;
  payoutAddress: string;
  promotionChannel: string;
  adminNote: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ReferralRecord {
  id: string;
  referrerUid: string;
  referrerCode: string;
  referredUid: string;
  referredEmail: string;
  rewardUsd: number;
  bonusDays: number;
  status: AffiliateStatus;
  approvalType: AffiliateApprovalMode;
  adminNote: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AffiliatePayoutRecord {
  id: string;
  userId: string;
  userEmail: string;
  amountUsd: number;
  method: AffiliatePayoutMethod;
  destination: string;
  note: string;
  status: AffiliateStatus;
  adminNote: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type DevicePlatform = 'desktop' | 'mobile' | 'tv' | 'router' | 'web';

export interface UserDeviceRecord {
  id: string;
  userId: string;
  deviceName: string;
  platform: DevicePlatform;
  osLabel: string;
  wgPublicKey: string;
  lastIp: string;
  status: 'active' | 'revoked';
  lastSeenAt?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PromoCouponRecord {
  code: string;
  discountPercent: number;
  active: boolean;
  maxUses: number;
  usedCount: number;
  note: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type NotificationKind = 'system' | 'payment' | 'support' | 'affiliate' | 'security';

export interface UserNotificationRecord {
  id: string;
  userId: string;
  title: string;
  message: string;
  kind: NotificationKind;
  read: boolean;
  createdAt?: unknown;
}

export interface AdminAuditLogRecord {
  id: string;
  adminUid: string;
  adminEmail: string;
  action: string;
  targetType: string;
  targetId: string;
  summary: string;
  createdAt?: unknown;
}

