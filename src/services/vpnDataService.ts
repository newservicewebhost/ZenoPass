import { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  DEFAULT_AFFILIATE_CONFIG,
  DEFAULT_PAYMENT_CONFIG,
  DEFAULT_SECURITY_SETTINGS,
  INITIAL_SERVERS,
} from '../data/mockVpnData';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  AccountPlan,
  AdminAuditLogRecord,
  AdminRoleRecord,
  AffiliateConfig,
  AffiliatePartnerRecord,
  AffiliatePayoutMethod,
  AffiliatePayoutRecord,
  AffiliateStatus,
  BillingCycle,
  DevicePlatform,
  IssueCategory,
  IssueReportRecord,
  IssueSeverity,
  IssueStatus,
  NotificationKind,
  PaymentConfig,
  PaymentRequestRecord,
  PaymentRequestStatus,
  PromoCouponRecord,
  ReferralRecord,
  SecuritySettings,
  SpeedLogRecord,
  SupportedLanguage,
  UserDeviceRecord,
  UserNotificationRecord,
  UserProfileRecord,
  VpnServer,
} from '../types/vpn';

function safeId(prefix: string): string {
  const random = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${random}`;
}

export const PENDING_USERNAME_KEY = 'zenopass_pending_username';

export function normalizeUsername(raw: string): string {
  return raw
    .trim()
    .replace(/^@+/, '')
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '_')
    .replace(/_+/g, '_')
    .slice(0, 24);
}

export function isValidUsernameFormat(username: string): boolean {
  return /^[a-z0-9_]{3,24}$/.test(username);
}

export function savePendingUsername(raw: string): void {
  try {
    const clean = normalizeUsername(raw);
    if (isValidUsernameFormat(clean)) {
      localStorage.setItem(PENDING_USERNAME_KEY, clean);
    }
  } catch {
    // ignore storage errors
  }
}

export function readPendingUsername(): string {
  try {
    return normalizeUsername(localStorage.getItem(PENDING_USERNAME_KEY) || '');
  } catch {
    return '';
  }
}

export function clearPendingUsername(): void {
  try {
    localStorage.removeItem(PENDING_USERNAME_KEY);
  } catch {
    // ignore storage errors
  }
}

export async function checkUsernameAvailable(
  rawUsername: string,
  currentUid?: string
): Promise<{ available: boolean; normalized: string; reason?: string }> {
  const normalized = normalizeUsername(rawUsername);
  if (normalized.length < 3) {
    return {
      available: false,
      normalized,
      reason: 'Use at least 3 characters (letters, numbers, or _).',
    };
  }
  if (!isValidUsernameFormat(normalized)) {
    return {
      available: false,
      normalized,
      reason: 'Only lowercase letters, numbers, and underscores (_) are allowed (3–24 chars).',
    };
  }

  try {
    const snap = await getDoc(doc(db, 'usernames', normalized));
    if (!snap.exists()) {
      return { available: true, normalized };
    }
    const data = snap.data() as { uid?: string };
    if (currentUid && data.uid === currentUid) {
      return { available: true, normalized };
    }
    return {
      available: false,
      normalized,
      reason: `@${normalized} is already taken. Try adding numbers or an underscore.`,
    };
  } catch {
    return { available: true, normalized };
  }
}

export async function claimUsername(
  uid: string,
  rawUsername: string,
  previousUsername?: string
): Promise<string> {
  const availability = await checkUsernameAvailable(rawUsername, uid);
  if (!availability.available) {
    throw new Error(availability.reason || 'That username is not available.');
  }

  const nextHandle = availability.normalized;
  const claimRef = doc(db, 'usernames', nextHandle);
  const existingSnap = await getDoc(claimRef);
  if (!existingSnap.exists()) {
    try {
      await setDoc(claimRef, {
        username: nextHandle,
        uid,
        createdAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `usernames/${nextHandle}`);
    }
  }

  try {
    await updateDoc(doc(db, 'users', uid), {
      username: nextHandle,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }

  if (previousUsername && previousUsername !== nextHandle && isValidUsernameFormat(previousUsername)) {
    try {
      await deleteDoc(doc(db, 'usernames', previousUsername));
    } catch {
      // ignore missing legacy handle
    }
  }

  return nextHandle;
}

export function profileToSecuritySettings(profile: UserProfileRecord): SecuritySettings {
  return {
    killSwitch: profile.killSwitch,
    autoConnectUntrustedWifi: profile.autoConnectUntrustedWifi,
    trustedNetworks: Array.isArray(profile.trustedNetworks) ? profile.trustedNetworks : [],
    adTrackerBlocker: profile.adTrackerBlocker,
    webrtcShield: profile.webrtcShield,
    ipv6LeakShield: profile.ipv6LeakShield,
    multiHopEnabled: profile.multiHopEnabled,
    multiHopEntryId: profile.multiHopEntryId,
    protocol: profile.preferredProtocol,
    dnsProvider: profile.dnsProvider,
    customDnsIp: profile.customDnsIp,
    splitTunnelMode: profile.splitTunnelMode,
    splitTunnelDomains: profile.splitTunnelDomains,
    language: profile.language,
  };
}

export async function ensureUserProfile(
  user: User,
  displayNameOverride?: string,
  usernameOverride?: string,
  defaults?: {
    language?: SupportedLanguage;
    preferredServerId?: string;
  }
): Promise<UserProfileRecord> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);

  let snap;
  try {
    snap = await getDoc(ref);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  const candidateRaw = usernameOverride || readPendingUsername();
  const candidateHandle = normalizeUsername(candidateRaw);

  if (snap.exists()) {
    const existingData = snap.data() as UserProfileRecord;
    if (!existingData.username && isValidUsernameFormat(candidateHandle)) {
      try {
        const claimed = await claimUsername(user.uid, candidateHandle);
        clearPendingUsername();
        return { ...existingData, username: claimed };
      } catch {
        clearPendingUsername();
      }
    }
    return existingData;
  }

  const cleanName = (displayNameOverride || user.displayName || user.email?.split('@')[0] || 'Zeno User')
    .trim()
    .slice(0, 80);

  let claimedUsername: string | undefined;
  if (isValidUsernameFormat(candidateHandle)) {
    try {
      const check = await checkUsernameAvailable(candidateHandle, user.uid);
      if (check.available) {
        await setDoc(doc(db, 'usernames', check.normalized), {
          username: check.normalized,
          uid: user.uid,
          createdAt: serverTimestamp(),
        });
        claimedUsername = check.normalized;
      }
    } catch {
      // proceed creating profile cleanly even if claim check raced
    }
  }
  clearPendingUsername();

  const newProfile: UserProfileRecord = {
    uid: user.uid,
    displayName: cleanName || 'Zeno User',
    ...(claimedUsername ? { username: claimedUsername } : {}),
    email: (user.email || 'user@zenopass.io').slice(0, 120),
    plan: 'freemium',
    accountStatus: 'active',
    preferredProtocol: DEFAULT_SECURITY_SETTINGS.protocol,
    preferredServerId: defaults?.preferredServerId || 'de-fra',
    killSwitch: DEFAULT_SECURITY_SETTINGS.killSwitch,
    autoConnectUntrustedWifi: DEFAULT_SECURITY_SETTINGS.autoConnectUntrustedWifi,
    adTrackerBlocker: DEFAULT_SECURITY_SETTINGS.adTrackerBlocker,
    webrtcShield: DEFAULT_SECURITY_SETTINGS.webrtcShield,
    ipv6LeakShield: DEFAULT_SECURITY_SETTINGS.ipv6LeakShield,
    multiHopEnabled: DEFAULT_SECURITY_SETTINGS.multiHopEnabled,
    multiHopEntryId: DEFAULT_SECURITY_SETTINGS.multiHopEntryId,
    dnsProvider: DEFAULT_SECURITY_SETTINGS.dnsProvider,
    customDnsIp: DEFAULT_SECURITY_SETTINGS.customDnsIp,
    splitTunnelMode: DEFAULT_SECURITY_SETTINGS.splitTunnelMode,
    splitTunnelDomains: DEFAULT_SECURITY_SETTINGS.splitTunnelDomains,
    trustedNetworks: [],
    language: defaults?.language || DEFAULT_SECURITY_SETTINGS.language,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(ref, newProfile);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }

  return newProfile;
}

export async function updateUserProfileFields(
  uid: string,
  updates: Partial<
    Pick<
      UserProfileRecord,
      | 'displayName'
      | 'username'
      | 'plan'
      | 'preferredProtocol'
      | 'preferredServerId'
      | 'killSwitch'
      | 'autoConnectUntrustedWifi'
      | 'adTrackerBlocker'
      | 'webrtcShield'
      | 'ipv6LeakShield'
      | 'multiHopEnabled'
      | 'multiHopEntryId'
      | 'dnsProvider'
      | 'customDnsIp'
      | 'splitTunnelMode'
      | 'splitTunnelDomains'
      | 'trustedNetworks'
      | 'language'
    >
  >
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      ...updates,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function checkIsAdminUser(user: User): Promise<boolean> {
  if (!user.emailVerified) return false;
  if (user.email === 'newservicewebhost@gmail.com') return true;
  const path = `admins/${user.uid}`;
  try {
    const snap = await getDoc(doc(db, 'admins', user.uid));
    return snap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export function subscribeServers(onData: (servers: VpnServer[]) => void): () => void {
  const path = 'servers';
  return onSnapshot(
    collection(db, path),
    (snapshot) => {
      if (snapshot.empty) {
        onData(INITIAL_SERVERS);
        return;
      }
      const remoteList = snapshot.docs.map((d) => d.data() as VpnServer);
      const byId = new Map<string, VpnServer>();
      for (const fallback of INITIAL_SERVERS) {
        byId.set(fallback.id, fallback);
      }
      for (const remote of remoteList) {
        byId.set(remote.id, remote);
      }
      onData(Array.from(byId.values()));
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function seedDefaultServers(forceMerge = false): Promise<void> {
  const path = 'servers';
  if (!forceMerge) {
    let existingSnap;
    try {
      existingSnap = await getDocs(collection(db, path));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
    if (!existingSnap.empty) return;
  }

  const batch = writeBatch(db);
  for (const server of INITIAL_SERVERS) {
    batch.set(
      doc(db, path, server.id),
      {
        ...server,
        continent: server.continent || 'Europe',
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function upsertServer(server: VpnServer): Promise<void> {
  const path = `servers/${server.id}`;
  try {
    await setDoc(doc(db, 'servers', server.id), {
      ...server,
      country: server.country.trim().slice(0, 60),
      city: server.city.trim().slice(0, 60),
      regionCode: server.regionCode.trim().toUpperCase().slice(0, 16),
      continent: server.continent || 'Europe',
      maskedIp: server.maskedIp.trim().slice(0, 45),
      tags: server.tags.slice(0, 5),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteServerById(serverId: string): Promise<void> {
  const path = `servers/${serverId}`;
  try {
    await deleteDoc(doc(db, 'servers', serverId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeMyIssueReports(
  uid: string,
  onData: (reports: IssueReportRecord[]) => void
): () => void {
  const path = 'issueReports';
  const q = query(
    collection(db, path),
    where('userId', '==', uid),
    orderBy('createdAt', 'desc')
  );
  return onSnapshot(
    q,
    (snapshot) => {
      onData(snapshot.docs.map((d) => d.data() as IssueReportRecord));
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeAllIssueReports(
  onData: (reports: IssueReportRecord[]) => void
): () => void {
  const path = 'issueReports';
  const q = query(collection(db, path), orderBy('createdAt', 'desc'));
  return onSnapshot(
    q,
    (snapshot) => {
      onData(snapshot.docs.map((d) => d.data() as IssueReportRecord));
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function createIssueReport(params: {
  user: User;
  category: IssueCategory;
  severity: IssueSeverity;
  subject: string;
  description: string;
  serverCode: string;
  protocol: string;
  detectedIp: string;
}): Promise<void> {
  const id = safeId('rep');
  const path = `issueReports/${id}`;
  const payload: IssueReportRecord = {
    id,
    userId: params.user.uid,
    userEmail: (params.user.email || 'user@zenopass.io').slice(0, 120),
    category: params.category,
    severity: params.severity,
    subject: params.subject.trim().slice(0, 120),
    description: params.description.trim().slice(0, 2000),
    serverCode: params.serverCode.slice(0, 32),
    protocol: params.protocol.slice(0, 32),
    detectedIp: params.detectedIp.slice(0, 64),
    status: 'open',
    adminResponse: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'issueReports', id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function adminUpdateIssueReport(
  reportId: string,
  updates: { status: IssueStatus; severity: IssueSeverity; adminResponse: string }
): Promise<void> {
  const path = `issueReports/${reportId}`;
  try {
    await updateDoc(doc(db, 'issueReports', reportId), {
      status: updates.status,
      severity: updates.severity,
      adminResponse: updates.adminResponse.trim().slice(0, 1500),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteIssueReport(reportId: string): Promise<void> {
  const path = `issueReports/${reportId}`;
  try {
    await deleteDoc(doc(db, 'issueReports', reportId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeMySpeedLogs(
  uid: string,
  onData: (logs: SpeedLogRecord[]) => void
): () => void {
  const path = 'speedLogs';
  const q = query(
    collection(db, path),
    where('userId', '==', uid),
    orderBy('createdAt', 'desc')
  );
  return onSnapshot(
    q,
    (snapshot) => {
      onData(snapshot.docs.map((d) => d.data() as SpeedLogRecord));
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function saveSpeedLog(params: {
  uid: string;
  pingMs: number;
  jitterMs: number;
  downloadMbps: number;
  uploadMbps: number;
  detectedIp: string;
  vpnActive: boolean;
  serverCode: string;
}): Promise<void> {
  const id = safeId('spd');
  const path = `speedLogs/${id}`;
  const record: SpeedLogRecord = {
    id,
    userId: params.uid,
    pingMs: Math.max(0, Math.round(params.pingMs)),
    jitterMs: Math.max(0, Number(params.jitterMs.toFixed(1))),
    downloadMbps: Math.max(0, Number(params.downloadMbps.toFixed(1))),
    uploadMbps: Math.max(0, Number(params.uploadMbps.toFixed(1))),
    detectedIp: params.detectedIp.slice(0, 64),
    vpnActive: params.vpnActive,
    serverCode: params.serverCode.slice(0, 32),
    createdAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'speedLogs', id), record);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export function subscribeAllUsers(onData: (users: UserProfileRecord[]) => void): () => void {
  const path = 'users';
  const q = query(collection(db, path), orderBy('createdAt', 'desc'));
  return onSnapshot(
    q,
    (snapshot) => {
      onData(snapshot.docs.map((d) => d.data() as UserProfileRecord));
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function adminUpdateUser(
  uid: string,
  updates: { plan: AccountPlan; accountStatus: 'active' | 'suspended' }
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      plan: updates.plan,
      accountStatus: updates.accountStatus,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeAdminRoles(onData: (admins: AdminRoleRecord[]) => void): () => void {
  const path = 'admins';
  return onSnapshot(
    collection(db, path),
    (snapshot) => {
      onData(snapshot.docs.map((d) => d.data() as AdminRoleRecord));
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function grantAdminRole(
  targetUid: string,
  targetEmail: string,
  grantedByUid: string
): Promise<void> {
  const path = `admins/${targetUid}`;
  try {
    await setDoc(doc(db, 'admins', targetUid), {
      uid: targetUid,
      email: targetEmail.slice(0, 120),
      grantedBy: grantedByUid,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function revokeAdminRole(targetUid: string): Promise<void> {
  const path = `admins/${targetUid}`;
  try {
    await deleteDoc(doc(db, 'admins', targetUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribePaymentConfig(onData: (config: PaymentConfig) => void): () => void {
  const path = 'appConfig/payments';
  return onSnapshot(
    doc(db, 'appConfig', 'payments'),
    (snapshot) => {
      if (!snapshot.exists()) {
        onData(DEFAULT_PAYMENT_CONFIG);
        return;
      }
      onData({ ...DEFAULT_PAYMENT_CONFIG, ...(snapshot.data() as PaymentConfig) });
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, path);
    }
  );
}

export async function savePaymentConfig(config: PaymentConfig): Promise<void> {
  const path = 'appConfig/payments';
  const payload: PaymentConfig = {
    id: 'payments',
    cardEnabled: Boolean(config.cardEnabled),
    walletEnabled: Boolean(config.walletEnabled),
    cryptoEnabled: Boolean(config.cryptoEnabled),
    manualEnabled: Boolean(config.manualEnabled),
    btcAddress: config.btcAddress.trim().slice(0, 140),
    ethAddress: config.ethAddress.trim().slice(0, 140),
    usdtTrc20Address: config.usdtTrc20Address.trim().slice(0, 140),
    manualInstructions: config.manualInstructions.trim().slice(0, 800),
    monthlyPriceUsd: Math.min(999, Math.max(0, Number(config.monthlyPriceUsd) || 0)),
    yearlyPriceUsd: Math.min(9999, Math.max(0, Number(config.yearlyPriceUsd) || 0)),
    maintenanceBanner: config.maintenanceBanner.trim().slice(0, 240),
    freeUserSpeedCapMbps: Math.min(10000, Math.max(1, Math.round(Number(config.freeUserSpeedCapMbps) || 50))),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'appConfig', 'payments'), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function createPaymentRequest(params: {
  user: User;
  method: 'crypto' | 'manual';
  assetLabel: string;
  billingCycle: BillingCycle;
  amountUsd: number;
  transactionRef: string;
  note: string;
}): Promise<void> {
  const id = safeId('pay');
  const path = `paymentRequests/${id}`;
  const payload: PaymentRequestRecord = {
    id,
    userId: params.user.uid,
    userEmail: (params.user.email || 'user@zenopass.io').slice(0, 120),
    method: params.method,
    assetLabel: params.assetLabel.trim().slice(0, 32) || 'USDT',
    billingCycle: params.billingCycle,
    amountUsd: Math.min(9999, Math.max(0, Number(params.amountUsd) || 0)),
    transactionRef: params.transactionRef.trim().slice(0, 160),
    note: params.note.trim().slice(0, 500),
    status: 'pending',
    adminNote: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'paymentRequests', id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export function subscribeMyPaymentRequests(
  uid: string,
  onData: (requests: PaymentRequestRecord[]) => void
): () => void {
  const path = 'paymentRequests';
  const q = query(
    collection(db, path),
    where('userId', '==', uid),
    orderBy('createdAt', 'desc')
  );
  return onSnapshot(
    q,
    (snapshot) => {
      onData(snapshot.docs.map((d) => d.data() as PaymentRequestRecord));
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeAllPaymentRequests(
  onData: (requests: PaymentRequestRecord[]) => void
): () => void {
  const path = 'paymentRequests';
  const q = query(collection(db, path), orderBy('createdAt', 'desc'));
  return onSnapshot(
    q,
    (snapshot) => {
      onData(snapshot.docs.map((d) => d.data() as PaymentRequestRecord));
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function adminResolvePaymentRequest(
  request: PaymentRequestRecord,
  decision: Extract<PaymentRequestStatus, 'approved' | 'rejected'>,
  adminNote: string
): Promise<void> {
  const path = `paymentRequests/${request.id}`;
  const batch = writeBatch(db);
  batch.update(doc(db, 'paymentRequests', request.id), {
    status: decision,
    adminNote: adminNote.trim().slice(0, 500),
    updatedAt: serverTimestamp(),
  });

  if (decision === 'approved') {
    batch.update(doc(db, 'users', request.userId), {
      plan: 'pro',
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export const PENDING_REFERRAL_KEY = 'zenopass_pending_referral_code';
export const EMAIL_LINK_STORAGE_KEY = 'zenopass_email_link_address';

export function normalizeRefCode(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 20);
}

export function isValidRefCodeFormat(code: string): boolean {
  return /^[A-Z0-9]{4,20}$/.test(code);
}

export function savePendingReferralCode(raw: string): void {
  try {
    const clean = normalizeRefCode(raw);
    if (isValidRefCodeFormat(clean)) {
      localStorage.setItem(PENDING_REFERRAL_KEY, clean);
    }
  } catch {
    // ignore storage errors
  }
}

export function readPendingReferralCode(): string {
  try {
    return normalizeRefCode(localStorage.getItem(PENDING_REFERRAL_KEY) || '');
  } catch {
    return '';
  }
}

export function clearPendingReferralCode(): void {
  try {
    localStorage.removeItem(PENDING_REFERRAL_KEY);
  } catch {
    // ignore storage errors
  }
}

export async function lookupReferralCode(
  rawCode: string
): Promise<{ valid: boolean; code: string; ownerUid?: string; ownerName?: string }> {
  const code = normalizeRefCode(rawCode);
  if (!isValidRefCodeFormat(code)) {
    return { valid: false, code };
  }
  try {
    const snap = await getDoc(doc(db, 'referralCodes', code));
    if (!snap.exists()) {
      return { valid: false, code };
    }
    const data = snap.data() as { code: string; ownerUid: string; ownerName: string };
    return { valid: true, code: data.code, ownerUid: data.ownerUid, ownerName: data.ownerName };
  } catch {
    return { valid: false, code };
  }
}

export function subscribeAffiliateConfig(onData: (config: AffiliateConfig) => void): () => void {
  const path = 'affiliateConfig/settings';
  return onSnapshot(
    doc(db, 'affiliateConfig', 'settings'),
    (snapshot) => {
      if (!snapshot.exists()) {
        onData(DEFAULT_AFFILIATE_CONFIG);
        return;
      }
      onData({ ...DEFAULT_AFFILIATE_CONFIG, ...(snapshot.data() as AffiliateConfig) });
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, path);
    }
  );
}

export async function saveAffiliateConfig(config: AffiliateConfig): Promise<void> {
  const path = 'affiliateConfig/settings';
  const payload: AffiliateConfig = {
    id: 'settings',
    programEnabled: Boolean(config.programEnabled),
    approvalMode: config.approvalMode === 'automatic' ? 'automatic' : 'manual',
    commissionPercent: Math.min(80, Math.max(0, Number(config.commissionPercent) || 0)),
    rewardPerReferralUsd: Math.min(500, Math.max(0, Number(config.rewardPerReferralUsd) || 0)),
    signupBonusDays: Math.min(365, Math.max(0, Math.round(Number(config.signupBonusDays) || 0))),
    minPayoutUsd: Math.min(1000, Math.max(1, Number(config.minPayoutUsd) || 10)),
    termsSummary: config.termsSummary.trim().slice(0, 800),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'affiliateConfig', 'settings'), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeMyAffiliatePartner(
  uid: string,
  onData: (partner: AffiliatePartnerRecord | null) => void
): () => void {
  const path = `affiliatePartners/${uid}`;
  return onSnapshot(
    doc(db, 'affiliatePartners', uid),
    (snapshot) => {
      if (!snapshot.exists()) {
        onData(null);
        return;
      }
      onData(snapshot.data() as AffiliatePartnerRecord);
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, path);
    }
  );
}

export function subscribeAllAffiliatePartners(
  onData: (partners: AffiliatePartnerRecord[]) => void
): () => void {
  const path = 'affiliatePartners';
  const q = query(collection(db, path), orderBy('createdAt', 'desc'));
  return onSnapshot(
    q,
    (snapshot) => {
      onData(snapshot.docs.map((d) => d.data() as AffiliatePartnerRecord));
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

async function generateUniqueReferralCode(seedSource: string): Promise<string> {
  const prefix = normalizeRefCode(seedSource).slice(0, 6) || 'ZENO';
  for (let i = 0; i < 6; i++) {
    const suffix = Math.random().toString(36).slice(2, 6).toUpperCase().replace(/[^A-Z0-9]/g, 'X');
    const candidate = `${prefix}${suffix}`.slice(0, 12);
    if (isValidRefCodeFormat(candidate)) {
      const existing = await getDoc(doc(db, 'referralCodes', candidate));
      if (!existing.exists()) {
        return candidate;
      }
    }
  }
  return `ZP${Date.now().toString(36).toUpperCase().slice(-8)}`;
}

export async function applyOrJoinAffiliateProgram(params: {
  user: User;
  displayName: string;
  username?: string;
  preferredCode?: string;
  payoutMethod: AffiliatePayoutMethod;
  payoutAddress: string;
  promotionChannel: string;
}): Promise<AffiliatePartnerRecord> {
  const cfgSnap = await getDoc(doc(db, 'affiliateConfig', 'settings'));
  const liveCfg: AffiliateConfig = cfgSnap.exists()
    ? { ...DEFAULT_AFFILIATE_CONFIG, ...(cfgSnap.data() as AffiliateConfig) }
    : DEFAULT_AFFILIATE_CONFIG;

  if (!liveCfg.programEnabled) {
    throw new Error('The Affiliate & Refer program is currently paused by the administrator.');
  }

  let chosenCode = normalizeRefCode(params.preferredCode || '');
  if (chosenCode && isValidRefCodeFormat(chosenCode)) {
    const codeSnap = await getDoc(doc(db, 'referralCodes', chosenCode));
    if (codeSnap.exists() && (codeSnap.data() as { ownerUid: string }).ownerUid !== params.user.uid) {
      throw new Error(`Referral code "${chosenCode}" is already claimed. Pick another code or leave blank for auto-generation.`);
    }
  } else {
    chosenCode = await generateUniqueReferralCode(
      params.username || params.displayName || params.user.email?.split('@')[0] || 'ZENO'
    );
  }

  const approvalMode = liveCfg.approvalMode === 'automatic' ? 'automatic' : 'manual';
  const status: AffiliateStatus = approvalMode === 'automatic' ? 'approved' : 'pending';
  const cleanName = (params.displayName || params.user.displayName || 'Zeno Partner').trim().slice(0, 80);

  const partnerRecord: AffiliatePartnerRecord = {
    uid: params.user.uid,
    displayName: cleanName,
    username: (params.username || '').slice(0, 24),
    email: (params.user.email || 'partner@zenopass.io').slice(0, 120),
    referralCode: chosenCode,
    status,
    approvalType: approvalMode,
    payoutMethod: params.payoutMethod,
    payoutAddress: params.payoutAddress.trim().slice(0, 160),
    promotionChannel: params.promotionChannel.trim().slice(0, 160),
    adminNote: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const batch = writeBatch(db);
  batch.set(doc(db, 'referralCodes', chosenCode), {
    code: chosenCode,
    ownerUid: params.user.uid,
    ownerName: cleanName,
    createdAt: serverTimestamp(),
  });
  batch.set(doc(db, 'affiliatePartners', params.user.uid), partnerRecord);

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `affiliatePartners/${params.user.uid}`);
  }

  return partnerRecord;
}

export async function updateMyAffiliatePartnerPrefs(
  uid: string,
  updates: {
    payoutMethod: AffiliatePayoutMethod;
    payoutAddress: string;
    promotionChannel: string;
  }
): Promise<void> {
  const path = `affiliatePartners/${uid}`;
  try {
    await updateDoc(doc(db, 'affiliatePartners', uid), {
      payoutMethod: updates.payoutMethod,
      payoutAddress: updates.payoutAddress.trim().slice(0, 160),
      promotionChannel: updates.promotionChannel.trim().slice(0, 160),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminResolveAffiliatePartner(
  uid: string,
  decision: Extract<AffiliateStatus, 'approved' | 'rejected'>,
  adminNote: string
): Promise<void> {
  const path = `affiliatePartners/${uid}`;
  try {
    await updateDoc(doc(db, 'affiliatePartners', uid), {
      status: decision,
      approvalType: 'manual',
      adminNote: adminNote.trim().slice(0, 500),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function claimReferralInvite(params: {
  user: User;
  rawCode: string;
}): Promise<{ status: AffiliateStatus; code: string; rewardUsd: number; bonusDays: number } | null> {
  const cleanCode = normalizeRefCode(params.rawCode);
  if (!isValidRefCodeFormat(cleanCode)) return null;

  const cfgSnap = await getDoc(doc(db, 'affiliateConfig', 'settings'));
  const liveCfg: AffiliateConfig = cfgSnap.exists()
    ? { ...DEFAULT_AFFILIATE_CONFIG, ...(cfgSnap.data() as AffiliateConfig) }
    : DEFAULT_AFFILIATE_CONFIG;

  if (!liveCfg.programEnabled) {
    throw new Error('The Affiliate & Refer program is currently paused by the administrator.');
  }

  const lookup = await lookupReferralCode(cleanCode);
  if (!lookup.valid || !lookup.ownerUid) {
    throw new Error(`Referral code "${cleanCode}" was not found.`);
  }
  if (lookup.ownerUid === params.user.uid) {
    throw new Error('You cannot apply your own referral invite code.');
  }

  const existingInbound = await getDocs(
    query(collection(db, 'referrals'), where('referredUid', '==', params.user.uid))
  );
  if (!existingInbound.empty) {
    throw new Error('A referral code has already been applied to your account.');
  }

  const approvalMode = liveCfg.approvalMode === 'automatic' ? 'automatic' : 'manual';
  const status: AffiliateStatus = approvalMode === 'automatic' ? 'approved' : 'pending';
  const id = `ref_${params.user.uid}`;
  const payload: ReferralRecord = {
    id,
    referrerUid: lookup.ownerUid,
    referrerCode: lookup.code,
    referredUid: params.user.uid,
    referredEmail: (params.user.email || 'user@zenopass.io').slice(0, 120),
    rewardUsd: liveCfg.rewardPerReferralUsd,
    bonusDays: liveCfg.signupBonusDays,
    status,
    approvalType: approvalMode,
    adminNote: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'referrals', id), payload);
    clearPendingReferralCode();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `referrals/${id}`);
  }

  return {
    status,
    code: lookup.code,
    rewardUsd: liveCfg.rewardPerReferralUsd,
    bonusDays: liveCfg.signupBonusDays,
  };
}

export async function recordPendingReferralOnAuth(user: User): Promise<void> {
  if (!user.emailVerified) return;
  const pendingCode = readPendingReferralCode();
  if (!pendingCode) return;
  try {
    await claimReferralInvite({ user, rawCode: pendingCode });
  } catch {
    clearPendingReferralCode();
  }
}

export function subscribeMyReferrals(
  uid: string,
  onData: (items: ReferralRecord[]) => void
): () => void {
  const path = 'referrals';
  const q = query(
    collection(db, path),
    where('referrerUid', '==', uid),
    orderBy('createdAt', 'desc')
  );
  return onSnapshot(
    q,
    (snapshot) => {
      onData(snapshot.docs.map((d) => d.data() as ReferralRecord));
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeMyInboundReferral(
  uid: string,
  onData: (item: ReferralRecord | null) => void
): () => void {
  const path = 'referrals';
  const q = query(collection(db, path), where('referredUid', '==', uid));
  return onSnapshot(
    q,
    (snapshot) => {
      onData(snapshot.empty ? null : (snapshot.docs[0].data() as ReferralRecord));
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeAllReferrals(onData: (items: ReferralRecord[]) => void): () => void {
  const path = 'referrals';
  const q = query(collection(db, path), orderBy('createdAt', 'desc'));
  return onSnapshot(
    q,
    (snapshot) => {
      onData(snapshot.docs.map((d) => d.data() as ReferralRecord));
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function adminResolveReferral(
  referralId: string,
  decision: Extract<AffiliateStatus, 'approved' | 'rejected'>,
  adminNote: string
): Promise<void> {
  const path = `referrals/${referralId}`;
  try {
    await updateDoc(doc(db, 'referrals', referralId), {
      status: decision,
      approvalType: 'manual',
      adminNote: adminNote.trim().slice(0, 500),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeMyAffiliatePayouts(
  uid: string,
  onData: (items: AffiliatePayoutRecord[]) => void
): () => void {
  const path = 'affiliatePayouts';
  const q = query(
    collection(db, path),
    where('userId', '==', uid),
    orderBy('createdAt', 'desc')
  );
  return onSnapshot(
    q,
    (snapshot) => {
      onData(snapshot.docs.map((d) => d.data() as AffiliatePayoutRecord));
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeAllAffiliatePayouts(
  onData: (items: AffiliatePayoutRecord[]) => void
): () => void {
  const path = 'affiliatePayouts';
  const q = query(collection(db, path), orderBy('createdAt', 'desc'));
  return onSnapshot(
    q,
    (snapshot) => {
      onData(snapshot.docs.map((d) => d.data() as AffiliatePayoutRecord));
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function createAffiliatePayout(params: {
  user: User;
  amountUsd: number;
  method: AffiliatePayoutMethod;
  destination: string;
  note: string;
}): Promise<void> {
  const id = safeId('apay');
  const path = `affiliatePayouts/${id}`;
  const payload: AffiliatePayoutRecord = {
    id,
    userId: params.user.uid,
    userEmail: (params.user.email || 'partner@zenopass.io').slice(0, 120),
    amountUsd: Math.min(10000, Math.max(1, Number(params.amountUsd) || 1)),
    method: params.method,
    destination: params.destination.trim().slice(0, 160),
    note: params.note.trim().slice(0, 500),
    status: 'pending',
    adminNote: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'affiliatePayouts', id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function adminResolveAffiliatePayout(
  payoutId: string,
  decision: Extract<AffiliateStatus, 'approved' | 'rejected'>,
  adminNote: string
): Promise<void> {
  const path = `affiliatePayouts/${payoutId}`;
  try {
    await updateDoc(doc(db, 'affiliatePayouts', payoutId), {
      status: decision,
      adminNote: adminNote.trim().slice(0, 500),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// ---------- Multi-Device Registry (/devices) ----------

export function subscribeMyDevices(
  uid: string,
  onData: (devices: UserDeviceRecord[]) => void
): () => void {
  const path = 'devices';
  const q = query(
    collection(db, path),
    where('userId', '==', uid),
    orderBy('lastSeenAt', 'desc')
  );
  return onSnapshot(
    q,
    (snapshot) => {
      onData(snapshot.docs.map((d) => d.data() as UserDeviceRecord));
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function registerUserDevice(params: {
  user: User;
  deviceName: string;
  platform: DevicePlatform;
  osLabel: string;
  wgPublicKey: string;
  lastIp: string;
}): Promise<UserDeviceRecord> {
  const id = safeId('dev');
  const path = `devices/${id}`;
  const payload: UserDeviceRecord = {
    id,
    userId: params.user.uid,
    deviceName: (params.deviceName.trim() || 'My Device').slice(0, 64),
    platform: params.platform,
    osLabel: (params.osLabel.trim() || 'Web Browser').slice(0, 64),
    wgPublicKey: params.wgPublicKey.trim().slice(0, 64),
    lastIp: (params.lastIp.trim() || '127.0.0.1').slice(0, 64),
    status: 'active',
    lastSeenAt: serverTimestamp(),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'devices', id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
  return payload;
}

export async function updateUserDevice(
  deviceId: string,
  updates: Partial<Pick<UserDeviceRecord, 'deviceName' | 'status' | 'lastIp' | 'wgPublicKey'>> & {
    touchLastSeen?: boolean;
  }
): Promise<void> {
  const path = `devices/${deviceId}`;
  const body: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (typeof updates.deviceName === 'string') {
    body.deviceName = updates.deviceName.trim().slice(0, 64) || 'My Device';
  }
  if (updates.status === 'active' || updates.status === 'revoked') {
    body.status = updates.status;
  }
  if (typeof updates.lastIp === 'string') {
    body.lastIp = updates.lastIp.trim().slice(0, 64) || '127.0.0.1';
  }
  if (typeof updates.wgPublicKey === 'string') {
    body.wgPublicKey = updates.wgPublicKey.trim().slice(0, 64);
  }
  if (updates.touchLastSeen) {
    body.lastSeenAt = serverTimestamp();
  }

  try {
    await updateDoc(doc(db, 'devices', deviceId), body);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteUserDevice(deviceId: string): Promise<void> {
  const path = `devices/${deviceId}`;
  try {
    await deleteDoc(doc(db, 'devices', deviceId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------- Promotional Discount Coupons (/promoCoupons) ----------

export function normalizeCouponCode(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 24);
}

export function isValidCouponFormat(code: string): boolean {
  return /^[A-Z0-9_-]{3,24}$/.test(code);
}

export async function lookupPromoCoupon(
  rawCode: string
): Promise<{ valid: boolean; coupon?: PromoCouponRecord; reason?: string }> {
  const code = normalizeCouponCode(rawCode);
  if (!isValidCouponFormat(code)) {
    return { valid: false, reason: 'Coupon codes must be 3–24 uppercase letters or numbers.' };
  }
  try {
    const snap = await getDoc(doc(db, 'promoCoupons', code));
    if (!snap.exists()) {
      return { valid: false, reason: `Code "${code}" was not found.` };
    }
    const coupon = snap.data() as PromoCouponRecord;
    if (!coupon.active) {
      return { valid: false, reason: `Code "${code}" is currently paused.` };
    }
    if (coupon.usedCount >= coupon.maxUses) {
      return { valid: false, reason: `Code "${code}" has reached its redemption limit.` };
    }
    return { valid: true, coupon };
  } catch {
    return { valid: false, reason: 'Unable to verify promo code right now.' };
  }
}

export async function redeemPromoCouponUse(coupon: PromoCouponRecord): Promise<void> {
  const path = `promoCoupons/${coupon.code}`;
  try {
    await updateDoc(doc(db, 'promoCoupons', coupon.code), {
      usedCount: coupon.usedCount + 1,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeAllPromoCoupons(
  onData: (coupons: PromoCouponRecord[]) => void
): () => void {
  const path = 'promoCoupons';
  const q = query(collection(db, path), orderBy('createdAt', 'desc'));
  return onSnapshot(
    q,
    (snapshot) => {
      onData(snapshot.docs.map((d) => d.data() as PromoCouponRecord));
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function upsertPromoCoupon(params: {
  code: string;
  discountPercent: number;
  active: boolean;
  maxUses: number;
  note: string;
  isNew?: boolean;
  existingUsedCount?: number;
}): Promise<void> {
  const code = normalizeCouponCode(params.code);
  if (!isValidCouponFormat(code)) {
    throw new Error('Coupon code must be 3–24 characters (A–Z, 0–9, _ or -).');
  }
  const path = `promoCoupons/${code}`;
  const discountPercent = Math.min(90, Math.max(1, Math.round(Number(params.discountPercent) || 10)));
  const maxUses = Math.min(100000, Math.max(1, Math.round(Number(params.maxUses) || 100)));
  const note = params.note.trim().slice(0, 200);

  try {
    if (params.isNew) {
      await setDoc(doc(db, 'promoCoupons', code), {
        code,
        discountPercent,
        active: Boolean(params.active),
        maxUses,
        usedCount: 0,
        note,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'promoCoupons', code), {
        discountPercent,
        active: Boolean(params.active),
        maxUses,
        ...(typeof params.existingUsedCount === 'number'
          ? { usedCount: params.existingUsedCount }
          : {}),
        note,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deletePromoCoupon(code: string): Promise<void> {
  const path = `promoCoupons/${code}`;
  try {
    await deleteDoc(doc(db, 'promoCoupons', code));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------- In-App User Notifications (/notifications) ----------

export function subscribeMyNotifications(
  uid: string,
  onData: (items: UserNotificationRecord[]) => void
): () => void {
  const path = 'notifications';
  const q = query(
    collection(db, path),
    where('userId', '==', uid),
    orderBy('createdAt', 'desc')
  );
  return onSnapshot(
    q,
    (snapshot) => {
      onData(snapshot.docs.map((d) => d.data() as UserNotificationRecord));
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function createUserNotification(params: {
  userId: string;
  title: string;
  message: string;
  kind: NotificationKind;
}): Promise<void> {
  const id = safeId('ntf');
  const path = `notifications/${id}`;
  const payload: UserNotificationRecord = {
    id,
    userId: params.userId,
    title: params.title.trim().slice(0, 100),
    message: params.message.trim().slice(0, 400),
    kind: params.kind,
    read: false,
    createdAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'notifications', id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function markNotificationRead(notificationId: string, read = true): Promise<void> {
  const path = `notifications/${notificationId}`;
  try {
    await updateDoc(doc(db, 'notifications', notificationId), { read });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function markAllNotificationsRead(items: UserNotificationRecord[]): Promise<void> {
  const unread = items.filter((n) => !n.read);
  if (unread.length === 0) return;
  const batch = writeBatch(db);
  unread.slice(0, 40).forEach((item) => {
    batch.update(doc(db, 'notifications', item.id), { read: true });
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'notifications');
  }
}

export async function deleteUserNotification(notificationId: string): Promise<void> {
  const path = `notifications/${notificationId}`;
  try {
    await deleteDoc(doc(db, 'notifications', notificationId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------- Immutable Admin Audit Log (/adminAuditLogs) ----------

export async function recordAdminAuditLog(params: {
  admin: User;
  action: string;
  targetType: string;
  targetId: string;
  summary: string;
}): Promise<void> {
  const id = safeId('aud');
  const path = `adminAuditLogs/${id}`;
  const payload: AdminAuditLogRecord = {
    id,
    adminUid: params.admin.uid,
    adminEmail: (params.admin.email || 'admin@zenopass.io').slice(0, 120),
    action: params.action.trim().slice(0, 64),
    targetType: params.targetType.trim().slice(0, 48),
    targetId: params.targetId.trim().slice(0, 128),
    summary: params.summary.trim().slice(0, 300),
    createdAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'adminAuditLogs', id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export function subscribeAdminAuditLogs(
  onData: (logs: AdminAuditLogRecord[]) => void
): () => void {
  const path = 'adminAuditLogs';
  const q = query(collection(db, path), orderBy('createdAt', 'desc'));
  return onSnapshot(
    q,
    (snapshot) => {
      onData(snapshot.docs.map((d) => d.data() as AdminAuditLogRecord));
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}



