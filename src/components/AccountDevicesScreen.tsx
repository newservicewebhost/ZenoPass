import React, { useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import {
  AtSign,
  Bell,
  Check,
  CheckCheck,
  CreditCard,
  Download,
  KeyRound,
  Laptop,
  LogIn,
  Monitor,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Router,
  ShieldCheck,
  Smartphone,
  Trash2,
  Tv,
  User as UserIcon,
} from 'lucide-react';
import {
  AccountPlan,
  DevicePlatform,
  NavTab,
  PaymentRequestRecord,
  RealIpInfo,
  UserDeviceRecord,
  UserNotificationRecord,
} from '../types/vpn';
import {
  checkUsernameAvailable,
  isValidUsernameFormat,
  normalizeUsername,
} from '../services/vpnDataService';
import { generateWireGuardKeypair } from '../utils/wireguardKeys';
import { PWAInstallButton } from './PWAInstallButton';

interface AccountDevicesScreenProps {
  currentUser: User | null;
  displayName: string | null;
  username: string | null;
  currentPlan: AccountPlan;
  isAdmin: boolean;
  realIpInfo: RealIpInfo | null;
  devices: UserDeviceRecord[];
  notifications: UserNotificationRecord[];
  paymentRequests: PaymentRequestRecord[];
  onOpenAuth: (mode?: 'login' | 'register') => void;
  onNavigate: (tab: NavTab) => void;
  onUpdateDisplayName: (name: string) => Promise<void>;
  onClaimUsername: (newUsername: string) => Promise<void>;
  onRegisterDevice: (params: {
    deviceName: string;
    platform: DevicePlatform;
    osLabel: string;
    wgPublicKey: string;
    lastIp: string;
  }) => Promise<void>;
  onUpdateDevice: (
    deviceId: string,
    updates: Partial<Pick<UserDeviceRecord, 'deviceName' | 'status' | 'lastIp' | 'wgPublicKey'>> & {
      touchLastSeen?: boolean;
    }
  ) => Promise<void>;
  onDeleteDevice: (deviceId: string) => Promise<void>;
  onMarkNotificationRead: (id: string) => Promise<void>;
  onMarkAllNotificationsRead: () => Promise<void>;
  onDeleteNotification: (id: string) => Promise<void>;
}

function detectClientPlatform(): { platform: DevicePlatform; osLabel: string; defaultName: string } {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent.toLowerCase() : '';
  if (ua.includes('smart-tv') || ua.includes('smarttv') || ua.includes('android tv') || ua.includes('googletv')) {
    return { platform: 'tv', osLabel: 'Android / Google TV', defaultName: 'Living Room TV' };
  }
  if (ua.includes('iphone') || ua.includes('ipad')) {
    return { platform: 'mobile', osLabel: 'iOS / iPadOS', defaultName: 'My iPhone / iPad' };
  }
  if (ua.includes('android')) {
    return { platform: 'mobile', osLabel: 'Android Mobile', defaultName: 'My Android Phone' };
  }
  if (ua.includes('mac os') || ua.includes('macintosh')) {
    return { platform: 'desktop', osLabel: 'macOS Desktop', defaultName: 'My MacBook' };
  }
  if (ua.includes('windows')) {
    return { platform: 'desktop', osLabel: 'Windows Desktop', defaultName: 'My Windows PC' };
  }
  if (ua.includes('linux')) {
    return { platform: 'desktop', osLabel: 'Linux Workstation', defaultName: 'My Linux PC' };
  }
  return { platform: 'web', osLabel: 'Web Client', defaultName: 'ZenoPass Web Session' };
}

function platformIcon(platform: DevicePlatform) {
  switch (platform) {
    case 'mobile':
      return <Smartphone className="h-4 w-4 text-[#00E5FF]" />;
    case 'tv':
      return <Tv className="h-4 w-4 text-[#A78BFA]" />;
    case 'router':
      return <Router className="h-4 w-4 text-emerald-300" />;
    case 'desktop':
      return <Laptop className="h-4 w-4 text-[#00E5FF]" />;
    default:
      return <Monitor className="h-4 w-4 text-slate-300" />;
  }
}

export const AccountDevicesScreen: React.FC<AccountDevicesScreenProps> = ({
  currentUser,
  displayName,
  username,
  currentPlan,
  isAdmin,
  realIpInfo,
  devices,
  notifications,
  paymentRequests,
  onOpenAuth,
  onNavigate,
  onUpdateDisplayName,
  onClaimUsername,
  onRegisterDevice,
  onUpdateDevice,
  onDeleteDevice,
  onMarkNotificationRead,
  onMarkAllNotificationsRead,
  onDeleteNotification,
}) => {
  const isVerified = Boolean(currentUser && currentUser.emailVerified);
  const maxDevices = currentPlan === 'pro' ? 6 : 1;
  const activeDevicesCount = devices.filter((d) => d.status === 'active').length;

  const [nameInput, setNameInput] = useState(displayName || '');
  const [usernameInput, setUsernameInput] = useState(username || '');
  const [usernameCheck, setUsernameCheck] = useState<{
    checking: boolean;
    available?: boolean;
    message?: string;
  }>({ checking: false });

  const [newDeviceName, setNewDeviceName] = useState('');
  const [newDevicePlatform, setNewDevicePlatform] = useState<DevicePlatform>('mobile');
  const [newDeviceOs, setNewDeviceOs] = useState('iOS / Android App');
  const [addDeviceOpen, setAddDeviceOpen] = useState(false);

  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState('');
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setNameInput(displayName || currentUser?.displayName || '');
  }, [displayName, currentUser]);

  useEffect(() => {
    setUsernameInput(username || '');
  }, [username]);

  useEffect(() => {
    const clean = normalizeUsername(usernameInput);
    if (!clean || clean === username) {
      setUsernameCheck({ checking: false });
      return;
    }
    if (!isValidUsernameFormat(clean)) {
      setUsernameCheck({
        checking: false,
        available: false,
        message: '3–24 lowercase letters, numbers, or underscores (_).',
      });
      return;
    }
    let cancelled = false;
    setUsernameCheck({ checking: true });
    const t = window.setTimeout(async () => {
      const res = await checkUsernameAvailable(clean, currentUser?.uid);
      if (cancelled) return;
      setUsernameCheck({
        checking: false,
        available: res.available,
        message: res.available ? `@${res.normalized} is available` : res.reason,
      });
    }, 300);
    return () => {
      cancelled = true;
      window.clearTimeout(t);
    };
  }, [usernameInput, username, currentUser?.uid]);

  const showToast = (msg: string) => {
    setErrorMsg(null);
    setNotice(msg);
    window.setTimeout(() => setNotice(null), 3500);
  };

  const handleSaveIdentity = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setBusyKey('identity');
    try {
      const cleanName = nameInput.trim();
      if (cleanName && cleanName !== displayName) {
        await onUpdateDisplayName(cleanName);
      }
      const cleanHandle = normalizeUsername(usernameInput);
      if (cleanHandle && cleanHandle !== username) {
        await onClaimUsername(cleanHandle);
      }
      showToast('Account identity updated.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save identity.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleRegisterCurrentDevice = async () => {
    setErrorMsg(null);
    if (activeDevicesCount >= maxDevices) {
      setErrorMsg(
        `Your ${currentPlan === 'pro' ? 'Pro' : 'Free'} plan supports up to ${maxDevices} active device${
          maxDevices > 1 ? 's' : ''
        }. Revoke an older device or upgrade to Pro.`
      );
      return;
    }
    setBusyKey('register-this');
    try {
      const detected = detectClientPlatform();
      const kp = await generateWireGuardKeypair();
      await onRegisterDevice({
        deviceName: detected.defaultName,
        platform: detected.platform,
        osLabel: realIpInfo?.deviceHint || detected.osLabel,
        wgPublicKey: kp.publicKey,
        lastIp: realIpInfo?.detectedIp || '127.0.0.1',
      });
      showToast(`Registered ${detected.defaultName} with a fresh WireGuard public key.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to register device.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleAddCustomDevice = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (activeDevicesCount >= maxDevices) {
      setErrorMsg(`Device limit reached (${maxDevices}). Revoke a device or upgrade to Pro.`);
      return;
    }
    setBusyKey('add-device');
    try {
      const kp = await generateWireGuardKeypair();
      await onRegisterDevice({
        deviceName: newDeviceName.trim() || 'New ZenoPass Device',
        platform: newDevicePlatform,
        osLabel: newDeviceOs.trim() || 'ZenoPass App',
        wgPublicKey: kp.publicKey,
        lastIp: realIpInfo?.detectedIp || '127.0.0.1',
      });
      setNewDeviceName('');
      setAddDeviceOpen(false);
      showToast('Device paired and WireGuard key provisioned.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to pair device.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleRotateKey = async (device: UserDeviceRecord) => {
    setBusyKey(`rot-${device.id}`);
    try {
      const kp = await generateWireGuardKeypair();
      await onUpdateDevice(device.id, {
        wgPublicKey: kp.publicKey,
        touchLastSeen: true,
      });
      showToast(`Rotated WireGuard key for ${device.deviceName}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Key rotation failed.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleExportAccountData = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      account: {
        uid: currentUser?.uid,
        email: currentUser?.email,
        displayName,
        username,
        plan: currentPlan,
        role: isAdmin ? 'admin' : 'user',
      },
      devices: devices.map((d) => ({
        id: d.id,
        deviceName: d.deviceName,
        platform: d.platform,
        osLabel: d.osLabel,
        wgPublicKey: d.wgPublicKey,
        status: d.status,
      })),
      paymentRequests: paymentRequests.map((p) => ({
        id: p.id,
        assetLabel: p.assetLabel,
        billingCycle: p.billingCycle,
        amountUsd: p.amountUsd,
        status: p.status,
        transactionRef: p.transactionRef,
      })),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `zenopass-account-${username || 'export'}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Account data exported.');
  };

  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
            Account, Devices &amp; Billing
          </h2>
          <p className="mt-1 text-sm text-slate-400">
            Manage your @username, paired multi-device WireGuard keys, receipts, and notifications.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <PWAInstallButton variant="compact" showFallbackInfo />
          {isVerified && (
            <button
              type="button"
              onClick={handleExportAccountData}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-white/10 bg-[#0E1420] px-3 text-xs font-medium text-slate-200 hover:border-[#00E5FF]/40 hover:text-[#00E5FF] whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export Data</span>
            </button>
          )}
        </div>
      </div>

      {notice && (
        <div
          role="status"
          className="rounded-xl border border-[#00E5FF]/40 bg-[#00E5FF]/10 px-4 py-3 text-xs text-[#00E5FF]"
        >
          {notice}
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-200"
        >
          {errorMsg}
        </div>
      )}

      {!isVerified ? (
        <section className="rounded-2xl border border-[#00E5FF]/30 bg-[#0E1420] p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <h3 className="font-display text-lg font-semibold text-white">
                Sign in to sync your devices, @username, and billing
              </h3>
              <p className="text-xs sm:text-sm text-slate-400 max-w-xl">
                Connect with Google or Direct Email to manage up to 6 devices with real WireGuard
                public keys, view payment receipts, and receive account notifications.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onOpenAuth('login')}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#00E5FF] to-[#7C3AED] px-5 text-xs font-semibold text-[#070B12] hover:brightness-110 whitespace-nowrap shrink-0"
            >
              <LogIn className="h-4 w-4" />
              <span>Sign In / Register</span>
            </button>
          </div>
        </section>
      ) : (
        <>
          {/* Identity & Subscription Strip */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <form
              onSubmit={handleSaveIdentity}
              className="lg:col-span-7 rounded-2xl border border-white/[0.08] bg-[#0E1420] p-5 sm:p-6 space-y-4"
            >
              <div className="flex items-center justify-between gap-3 border-b border-white/[0.06] pb-3.5">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#00E5FF]/35 bg-[#00E5FF]/10 text-[#00E5FF]">
                    <UserIcon className="h-4 w-4" />
                  </div>
                  <div>
                    <h3 className="font-display text-base font-semibold text-white">
                      Profile Identity
                    </h3>
                    <p className="text-xs text-slate-400 truncate">{currentUser?.email}</p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/30 bg-emerald-400/10 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300">
                  <ShieldCheck className="h-3 w-3" />
                  <span>Verified</span>
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="acct-name" className="block text-xs text-slate-400 mb-1.5">
                    Display Name
                  </label>
                  <input
                    id="acct-name"
                    type="text"
                    maxLength={80}
                    value={nameInput}
                    onChange={(e) => setNameInput(e.target.value)}
                    placeholder="Alex Mercer"
                    className="h-10 w-full rounded-xl border border-white/10 bg-[#090D16] px-3 text-xs text-white focus:border-[#00E5FF]/60 focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="acct-username" className="block text-xs text-slate-400 mb-1.5">
                    Unique @Username
                  </label>
                  <div className="relative">
                    <AtSign className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#00E5FF]" />
                    <input
                      id="acct-username"
                      type="text"
                      maxLength={24}
                      value={usernameInput}
                      onChange={(e) => setUsernameInput(normalizeUsername(e.target.value))}
                      placeholder="alex_secure"
                      className="h-10 w-full rounded-xl border border-white/10 bg-[#090D16] pl-8 pr-3 text-xs font-mono text-white focus:border-[#00E5FF]/60 focus:outline-none"
                    />
                  </div>
                  {usernameCheck.checking ? (
                    <div className="mt-1 text-[11px] text-slate-400">Checking handle...</div>
                  ) : usernameCheck.message ? (
                    <div
                      className={`mt-1 text-[11px] ${
                        usernameCheck.available ? 'text-[#00E5FF]' : 'text-rose-300'
                      }`}
                    >
                      {usernameCheck.message}
                    </div>
                  ) : null}
                </div>
              </div>

              <div className="flex justify-end pt-1">
                <button
                  type="submit"
                  disabled={busyKey === 'identity'}
                  className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-[#00E5FF] px-4 text-xs font-semibold text-[#070B12] hover:bg-cyan-300 disabled:opacity-60"
                >
                  <Check className="h-3.5 w-3.5" />
                  <span>{busyKey === 'identity' ? 'Saving...' : 'Save Identity'}</span>
                </button>
              </div>
            </form>

            {/* Subscription Summary Card */}
            <div className="lg:col-span-5 rounded-2xl border border-white/[0.08] bg-[#0E1420] p-5 sm:p-6 flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-slate-400">Current Tier</span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      currentPlan === 'pro'
                        ? 'bg-[#00E5FF]/15 text-[#00E5FF]'
                        : 'bg-white/10 text-slate-300'
                    }`}
                  >
                    {currentPlan === 'pro' ? 'ZenoPass Pro' : 'Freemium'}
                  </span>
                </div>

                <div>
                  <div className="font-display text-2xl font-bold text-white tabular-nums">
                    {activeDevicesCount} / {maxDevices} Active Devices
                  </div>
                  <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#090D16]">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#00E5FF] to-[#7C3AED] transition-all"
                      style={{
                        width: `${Math.min(100, Math.round((activeDevicesCount / maxDevices) * 100))}%`,
                      }}
                    />
                  </div>
                </div>

                <div className="text-xs text-slate-400 space-y-1">
                  <div>
                    Role:{' '}
                    <span className="font-medium text-white">
                      {isAdmin ? 'Administrator' : 'Member'}
                    </span>
                  </div>
                  <div>
                    Bandwidth:{' '}
                    <span className="font-medium text-white">
                      {currentPlan === 'pro' ? '10 Gbps Uncapped + Multi-Hop' : 'Standard Free Tier'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => onNavigate('plans')}
                  className="flex-1 min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#00E5FF] to-[#7C3AED] px-4 text-xs font-semibold text-[#070B12] hover:brightness-110 whitespace-nowrap"
                >
                  <CreditCard className="h-3.5 w-3.5" />
                  <span>{currentPlan === 'pro' ? 'Manage Plan' : 'Upgrade to Pro'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('apps')}
                  className="min-h-[40px] inline-flex items-center justify-center rounded-xl border border-white/10 bg-[#090D16] px-4 text-xs font-medium text-slate-200 hover:border-[#00E5FF]/40 hover:text-[#00E5FF] whitespace-nowrap"
                >
                  Get Apps
                </button>
              </div>
            </div>
          </div>

          {/* My Paired Devices & WireGuard Keys */}
          <section className="rounded-2xl border border-white/[0.08] bg-[#0E1420] overflow-hidden">
            <div className="border-b border-white/[0.08] px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-base font-semibold text-white">
                  Registered VPN Devices &amp; WireGuard Keys
                </h3>
                <p className="text-xs text-slate-400">
                  Each paired device receives a unique Curve25519 public key and can be revoked remotely.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={busyKey === 'register-this'}
                  onClick={() => void handleRegisterCurrentDevice()}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#00E5FF] px-3.5 text-xs font-semibold text-[#070B12] hover:bg-cyan-300 disabled:opacity-60 whitespace-nowrap"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>{busyKey === 'register-this' ? 'Provisioning...' : 'Add This Device'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setAddDeviceOpen((v) => !v)}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-white/10 bg-[#090D16] px-3.5 text-xs font-medium text-slate-200 hover:border-[#00E5FF]/40 whitespace-nowrap"
                >
                  <KeyRound className="h-3.5 w-3.5 text-[#A78BFA]" />
                  <span>Pair Other Device</span>
                </button>
              </div>
            </div>

            {addDeviceOpen && (
              <form
                onSubmit={handleAddCustomDevice}
                className="border-b border-white/[0.08] bg-[#090D16] p-5 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end"
              >
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Device Label</label>
                  <input
                    type="text"
                    required
                    maxLength={64}
                    value={newDeviceName}
                    onChange={(e) => setNewDeviceName(e.target.value)}
                    placeholder="e.g. Bedroom Fire TV"
                    className="h-10 w-full rounded-xl border border-white/10 bg-[#0E1420] px-3 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Device Type</label>
                  <select
                    value={newDevicePlatform}
                    onChange={(e) => setNewDevicePlatform(e.target.value as DevicePlatform)}
                    className="zeno-select h-10 w-full rounded-xl border border-white/10 bg-[#0E1420] px-3 text-xs text-white"
                  >
                    <option value="mobile">Mobile (iOS / Android)</option>
                    <option value="desktop">Desktop (Win / Mac / Linux)</option>
                    <option value="tv">Smart TV (Android / Apple TV)</option>
                    <option value="router">Wi-Fi Router</option>
                    <option value="web">Web Browser</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">OS / Client Note</label>
                  <input
                    type="text"
                    maxLength={64}
                    value={newDeviceOs}
                    onChange={(e) => setNewDeviceOs(e.target.value)}
                    placeholder="Android TV 14"
                    className="h-10 w-full rounded-xl border border-white/10 bg-[#0E1420] px-3 text-xs text-white"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busyKey === 'add-device'}
                  className="min-h-[40px] rounded-xl bg-gradient-to-r from-[#00E5FF] to-[#7C3AED] px-4 text-xs font-semibold text-[#070B12] hover:brightness-110"
                >
                  {busyKey === 'add-device' ? 'Generating Key...' : 'Create Device Key'}
                </button>
              </form>
            )}

            {devices.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-400">
                No devices registered yet. Click &ldquo;Add This Device&rdquo; above to bind this
                browser/device with a dedicated WireGuard public key.
              </div>
            ) : (
              <ul className="divide-y divide-white/[0.06]">
                {devices.map((dev) => {
                  const isRenaming = renamingId === dev.id;
                  return (
                    <li
                      key={dev.id}
                      className="px-5 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-[#090D16]">
                          {platformIcon(dev.platform)}
                        </div>
                        <div className="min-w-0 space-y-1">
                          {isRenaming ? (
                            <div className="flex items-center gap-2">
                              <input
                                type="text"
                                value={renameText}
                                onChange={(e) => setRenameText(e.target.value)}
                                maxLength={64}
                                className="h-8 rounded-lg border border-[#00E5FF]/50 bg-[#090D16] px-2.5 text-xs text-white"
                              />
                              <button
                                type="button"
                                onClick={async () => {
                                  await onUpdateDevice(dev.id, { deviceName: renameText });
                                  setRenamingId(null);
                                  showToast('Device renamed.');
                                }}
                                className="rounded-lg bg-[#00E5FF] px-2.5 py-1 text-[11px] font-semibold text-[#070B12]"
                              >
                                Save
                              </button>
                            </div>
                          ) : (
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-medium text-sm text-white">
                                {dev.deviceName}
                              </span>
                              <span
                                className={`rounded-full px-2 py-0.5 text-[10px] font-semibold capitalize ${
                                  dev.status === 'active'
                                    ? 'bg-emerald-400/15 text-emerald-300'
                                    : 'bg-rose-500/15 text-rose-300'
                                }`}
                              >
                                {dev.status}
                              </span>
                            </div>
                          )}
                          <div className="text-xs text-slate-400 flex flex-wrap items-center gap-x-2">
                            <span>{dev.osLabel}</span>
                            <span>·</span>
                            <span className="font-mono">IP: {dev.lastIp}</span>
                          </div>
                          <div className="font-mono text-[11px] text-slate-500 truncate max-w-md">
                            WG PubKey: {dev.wgPublicKey}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setRenamingId(dev.id);
                            setRenameText(dev.deviceName);
                          }}
                          title="Rename device"
                          className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-white/10 bg-[#090D16] px-2.5 text-xs text-slate-300 hover:text-white"
                        >
                          <Pencil className="h-3 w-3" />
                          <span>Rename</span>
                        </button>
                        <button
                          type="button"
                          disabled={busyKey === `rot-${dev.id}`}
                          onClick={() => void handleRotateKey(dev)}
                          className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-white/10 bg-[#090D16] px-2.5 text-xs text-slate-300 hover:border-[#00E5FF]/40 hover:text-[#00E5FF]"
                        >
                          <RefreshCw className="h-3 w-3" />
                          <span>Rotate Key</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void onUpdateDevice(dev.id, {
                              status: dev.status === 'active' ? 'revoked' : 'active',
                              touchLastSeen: true,
                            })
                          }
                          className={`inline-flex min-h-[34px] items-center gap-1 rounded-lg border px-2.5 text-xs font-medium ${
                            dev.status === 'active'
                              ? 'border-amber-400/35 bg-amber-400/10 text-amber-200 hover:bg-amber-400/20'
                              : 'border-[#00E5FF]/35 bg-[#00E5FF]/10 text-[#00E5FF]'
                          }`}
                        >
                          <RotateCcw className="h-3 w-3" />
                          <span>{dev.status === 'active' ? 'Revoke' : 'Restore'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void onDeleteDevice(dev.id)}
                          aria-label={`Remove ${dev.deviceName}`}
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-[#090D16] text-slate-400 hover:border-rose-500/40 hover:text-rose-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* Notifications & Billing Receipts Split */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Notifications */}
            <section className="rounded-2xl border border-white/[0.08] bg-[#0E1420] overflow-hidden flex flex-col">
              <div className="border-b border-white/[0.08] px-5 py-4 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Bell className="h-4 w-4 text-[#00E5FF]" />
                  <h3 className="font-display text-base font-semibold text-white">
                    Notifications ({unreadCount} unread)
                  </h3>
                </div>
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={() => void onMarkAllNotificationsRead()}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#00E5FF] hover:underline"
                  >
                    <CheckCheck className="h-3.5 w-3.5" />
                    <span>Mark all read</span>
                  </button>
                )}
              </div>

              {notifications.length === 0 ? (
                <div className="p-6 text-xs text-slate-400">
                  No notifications yet. Admin replies, payment approvals, and security updates appear here.
                </div>
              ) : (
                <ul className="divide-y divide-white/[0.06] max-h-80 overflow-y-auto">
                  {notifications.map((n) => (
                    <li
                      key={n.id}
                      className={`px-5 py-3.5 flex items-start justify-between gap-3 ${
                        n.read ? 'opacity-70' : 'bg-[#00E5FF]/[0.03]'
                      }`}
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2">
                          {!n.read && <span className="h-2 w-2 rounded-full bg-[#00E5FF] shrink-0" />}
                          <span className="text-xs font-semibold text-white">{n.title}</span>
                          <span className="text-[10px] uppercase text-slate-500">{n.kind}</span>
                        </div>
                        <p className="text-xs text-slate-400 leading-relaxed">{n.message}</p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {!n.read && (
                          <button
                            type="button"
                            onClick={() => void onMarkNotificationRead(n.id)}
                            className="rounded-md border border-white/10 px-2 py-1 text-[11px] text-slate-300 hover:text-white"
                          >
                            Read
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void onDeleteNotification(n.id)}
                          aria-label="Delete notification"
                          className="p-1 text-slate-500 hover:text-rose-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* Billing Receipts */}
            <section className="rounded-2xl border border-white/[0.08] bg-[#0E1420] overflow-hidden flex flex-col">
              <div className="border-b border-white/[0.08] px-5 py-4 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <CreditCard className="h-4 w-4 text-[#A78BFA]" />
                  <h3 className="font-display text-base font-semibold text-white">
                    Billing &amp; Payment Receipts
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('plans')}
                  className="text-xs font-medium text-[#00E5FF] hover:underline"
                >
                  Open Plans
                </button>
              </div>

              {paymentRequests.length === 0 ? (
                <div className="p-6 text-xs text-slate-400">
                  No crypto or manual payment submissions on file yet.
                </div>
              ) : (
                <ul className="divide-y divide-white/[0.06] max-h-80 overflow-y-auto">
                  {paymentRequests.map((req) => (
                    <li key={req.id} className="px-5 py-3.5 flex items-center justify-between gap-3">
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-2 text-xs font-semibold text-white">
                          <span>
                            Pro ({req.billingCycle}) · {req.assetLabel}
                          </span>
                          <span className="font-mono text-[#00E5FF] tabular-nums">
                            ${req.amountUsd.toFixed(2)}
                          </span>
                        </div>
                        <div className="font-mono text-[11px] text-slate-500 truncate">
                          TXID: {req.transactionRef}
                        </div>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold capitalize ${
                          req.status === 'approved'
                            ? 'bg-emerald-400/15 text-emerald-300'
                            : req.status === 'rejected'
                              ? 'bg-rose-500/15 text-rose-300'
                              : 'bg-amber-400/15 text-amber-300'
                        }`}
                      >
                        {req.status}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </>
      )}
    </div>
  );
};
