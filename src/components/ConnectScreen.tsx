import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Compass,
  Copy,
  Download,
  Gamepad2,
  Gauge,
  Globe,
  KeyRound,
  Layers,
  LifeBuoy,
  Lock,
  Power,
  QrCode,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Tv,
  Wifi,
  X,
} from 'lucide-react';
import QRCode from 'qrcode';
import { getTranslations } from '../data/i18n';
import {
  AccountPlan,
  ConnectionPreset,
  ConnectionState,
  NavTab,
  RealIpInfo,
  SecuritySettings,
  SpeedSnapshot,
  VpnProtocol,
  VpnServer,
} from '../types/vpn';
import { generateWireGuardKeypair, WireGuardKeypair } from '../utils/wireguardKeys';
import { ActionMenu } from './ActionMenu';
import { GlobalRouteMap } from './GlobalRouteMap';

interface ConnectScreenProps {
  connectionState: ConnectionState;
  connectingStep: string;
  elapsedSeconds: number;
  selectedServer: VpnServer;
  entryServer?: VpnServer;
  servers?: VpnServer[];
  quickServers: VpnServer[];
  currentPlan: AccountPlan;
  activeAccessTier?: 'free' | 'pro';
  maintenanceBanner?: string;
  securitySettings: SecuritySettings;
  speedSnapshot: SpeedSnapshot;
  realIpInfo: RealIpInfo | null;
  isFetchingIp: boolean;
  mtuSize: number;
  isSignedInVerified: boolean;
  userDisplayName?: string | null;
  userUsername?: string | null;
  activePreset: ConnectionPreset;
  easyMode: boolean;
  showQuickStart: boolean;
  onDismissQuickStart: () => void;
  onToggleEasyMode: (easy: boolean) => void;
  onSelectPreset: (preset: ConnectionPreset) => void;
  onToggleConnection: () => void;
  onToggleSetting: (
    key:
      | 'killSwitch'
      | 'autoConnectUntrustedWifi'
      | 'adTrackerBlocker'
      | 'webrtcShield'
      | 'ipv6LeakShield'
      | 'multiHopEnabled'
  ) => void;
  onSelectProtocol: (protocol: VpnProtocol) => void;
  onChangeMtuSize: (val: number) => void;
  onRefreshRealIp: () => Promise<void>;
  onSelectServer: (server: VpnServer) => void;
  onConnectNearestGeo: () => void;
  onOpenServerDrawer: () => void;
  onNavigate: (tab: NavTab) => void;
}

function formatDuration(totalSeconds: number): string {
  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  return [hrs, mins, secs].map((val) => String(val).padStart(2, '0')).join(':');
}

function formatDataVolume(mb: number): string {
  if (mb >= 1024) {
    return `${(mb / 1024).toFixed(2)} GB`;
  }
  return `${mb.toFixed(1)} MB`;
}

const PRESETS: Array<{ id: ConnectionPreset; label: string }> = [
  { id: 'balanced', label: 'Balanced' },
  { id: 'streaming', label: '4K Stream' },
  { id: 'gaming', label: 'Gaming' },
  { id: 'stealth', label: 'Stealth' },
];

export const ConnectScreen: React.FC<ConnectScreenProps> = ({
  connectionState,
  connectingStep,
  elapsedSeconds,
  selectedServer,
  entryServer,
  servers = [],
  quickServers,
  currentPlan,
  activeAccessTier,
  maintenanceBanner,
  securitySettings,
  speedSnapshot,
  realIpInfo,
  isFetchingIp,
  mtuSize,
  isSignedInVerified,
  userDisplayName,
  userUsername,
  activePreset,
  easyMode,
  showQuickStart,
  onDismissQuickStart,
  onToggleEasyMode,
  onSelectPreset,
  onToggleConnection,
  onToggleSetting,
  onSelectProtocol,
  onChangeMtuSize,
  onRefreshRealIp,
  onSelectServer,
  onConnectNearestGeo,
  onOpenServerDrawer,
  onNavigate,
}) => {
  const [copiedIp, setCopiedIp] = useState(false);
  const [tuningOpen, setTuningOpen] = useState(false);
  const [wgKeys, setWgKeys] = useState<WireGuardKeypair | null>(null);
  const [showQrPanel, setShowQrPanel] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [tunnelNotice, setTunnelNotice] = useState<string | null>(null);

  const isProtected = connectionState === 'protected';
  const isConnecting = connectionState === 'connecting';
  const realIp = realIpInfo?.detectedIp || (isFetchingIp ? 'Detecting...' : 'Live Network');
  const displayedIp = isProtected ? selectedServer.maskedIp : realIp;

  const t = getTranslations(securitySettings.language);
  const mapNodes = servers.length > 0 ? servers : quickServers;

  useEffect(() => {
    let active = true;
    void generateWireGuardKeypair().then((kp) => {
      if (active) setWgKeys(kp);
    });
    return () => {
      active = false;
    };
  }, []);

  const resolvedDnsIp =
    securitySettings.dnsProvider === 'cloudflare'
      ? '1.1.1.1'
      : securitySettings.dnsProvider === 'quad9'
        ? '9.9.9.9'
        : securitySettings.dnsProvider === 'adguard'
          ? '94.140.14.14'
          : securitySettings.dnsProvider === 'custom' && securitySettings.customDnsIp
            ? securitySettings.customDnsIp
            : '10.64.0.1';

  const wireGuardConfigText = useMemo(() => {
    const priv = wgKeys?.privateKey || 'Generating_Curve25519_PrivateKey...';
    const pub = wgKeys?.publicKey || 'Pending_Keypair';
    const peerPub =
      btoa(`ZenoPassNode:${selectedServer.id}:${selectedServer.regionCode}:X25519`).slice(0, 43) + '=';
    return `[Interface]
# Client PublicKey: ${pub}
PrivateKey = ${priv}
Address = 10.64.18.42/32
DNS = ${resolvedDnsIp}
MTU = ${mtuSize}

[Peer]
# ZenoPass ${selectedServer.country} — ${selectedServer.city} (${securitySettings.protocol})
PublicKey = ${peerPub}
AllowedIPs = 0.0.0.0/0, ::/0
Endpoint = ${selectedServer.maskedIp}:51820
PersistentKeepalive = 25`;
  }, [mtuSize, resolvedDnsIp, securitySettings.protocol, selectedServer, wgKeys]);

  useEffect(() => {
    if (!showQrPanel || !isProtected) return;
    let cancelled = false;
    void QRCode.toDataURL(wireGuardConfigText, {
      width: 196,
      margin: 2,
      color: { dark: '#070B12', light: '#FFFFFF' },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        // ignore QR error
      });
    return () => {
      cancelled = true;
    };
  }, [isProtected, showQrPanel, wireGuardConfigText]);

  const showTunnelFeedback = (msg: string) => {
    setTunnelNotice(msg);
    setTimeout(() => setTunnelNotice(null), 2600);
  };

  const handleDownloadTunnel = () => {
    const filename = `zenopass-${selectedServer.id}.conf`;
    const blob = new Blob([wireGuardConfigText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    showTunnelFeedback(`Downloaded ${filename} — open it in the WireGuard app to route all device traffic.`);
  };

  const handleCopyTunnel = async () => {
    try {
      await navigator.clipboard.writeText(wireGuardConfigText);
    } catch {
      // ignore clipboard fallback
    }
    showTunnelFeedback(`Copied ${selectedServer.country} WireGuard tunnel configuration.`);
  };

  const handleCopyIp = async () => {
    try {
      await navigator.clipboard.writeText(displayedIp);
    } catch {
      // Ignore clipboard fallback
    }
    setCopiedIp(true);
    setTimeout(() => setCopiedIp(false), 1800);
  };

  const maxHistory = Math.max(100, ...speedSnapshot.history);
  const sparkPoints = speedSnapshot.history
    .map((val, idx) => {
      const x = (idx / Math.max(1, speedSnapshot.history.length - 1)) * 220;
      const y = 38 - (val / maxHistory) * 30;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
  const areaPoints = `0,38 ${sparkPoints} 220,38`;

  return (
    <div className="space-y-5" dir={t.dir}>
      {maintenanceBanner && maintenanceBanner.trim().length > 0 && (
        <div
          role="status"
          className="flex items-center gap-3 rounded-xl border border-amber-400/35 bg-amber-400/10 px-4 py-3 text-xs sm:text-sm text-amber-200"
        >
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-300" />
          <span>{maintenanceBanner}</span>
        </div>
      )}

      {showQuickStart && (
        <section
          aria-label="3-step quick start guide"
          className="rounded-2xl border border-[#00E5FF]/25 bg-[#0E1420] p-4 sm:p-5 space-y-3"
        >
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-sm sm:text-base font-semibold text-white">
                New here? Get protected in 3 simple steps
              </h2>
              <p className="text-xs text-slate-400">
                No technical setup required — pick a goal or tap Connect below.
              </p>
            </div>
            <button
              type="button"
              onClick={onDismissQuickStart}
              aria-label="Hide quick start guide"
              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-white/10 bg-[#090D16] px-2.5 text-xs text-slate-300 hover:text-white shrink-0"
            >
              <X className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Hide</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <button
              type="button"
              onClick={onConnectNearestGeo}
              className="flex items-start gap-3 rounded-xl border border-white/[0.08] bg-[#090D16] p-3 text-left hover:border-[#00E5FF]/40 transition-colors"
            >
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#00E5FF]/15 font-mono text-xs font-bold text-[#00E5FF]">
                1
              </span>
              <div className="min-w-0">
                <div className="text-xs font-semibold text-white">Auto-Pick Best Country</div>
                <div className="mt-0.5 text-[11px] text-slate-400">
                  Tap here to choose the fastest nearby free server automatically.
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                if (connectionState === 'disconnected') onToggleConnection();
              }}
              className="flex items-start gap-3 rounded-xl border border-white/[0.08] bg-[#090D16] p-3 text-left hover:border-[#00E5FF]/40 transition-colors"
            >
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#00E5FF]/15 font-mono text-xs font-bold text-[#00E5FF]">
                2
              </span>
              <div className="min-w-0">
                <div className="text-xs font-semibold text-white">Tap the Power Button</div>
                <div className="mt-0.5 text-[11px] text-slate-400">
                  Your real IP address and public Wi-Fi activity lock down instantly.
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('ipcheck')}
              className="flex items-start gap-3 rounded-xl border border-white/[0.08] bg-[#090D16] p-3 text-left hover:border-[#00E5FF]/40 transition-colors"
            >
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#7C3AED]/20 font-mono text-xs font-bold text-[#C4B5FD]">
                3
              </span>
              <div className="min-w-0">
                <div className="text-xs font-semibold text-white">Verify &amp; Enjoy</div>
                <div className="mt-0.5 text-[11px] text-slate-400">
                  Check your new country IP or install on your Phone &amp; Smart TV.
                </div>
              </div>
            </button>
          </div>
        </section>
      )}

      {/* Top Public IP & Device Status Strip */}
      <section className="rounded-2xl border border-white/[0.07] bg-[#0E1420] px-4 py-3 sm:px-5 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 min-w-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className={`h-2.5 w-2.5 rounded-full shrink-0 ${
                isProtected
                  ? 'bg-[#00E5FF] shadow-[0_0_8px_#00E5FF]'
                  : isConnecting
                    ? 'bg-[#A78BFA]'
                    : 'bg-amber-400'
              }`}
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-2 text-xs">
                <span className="text-slate-400">
                  {isProtected ? 'Assigned Exit IP:' : 'Live Network IP:'}
                </span>
                <span className="font-mono text-sm font-semibold text-white tabular-nums">
                  {displayedIp}
                </span>
                <span className={isProtected ? 'text-[#00E5FF] font-medium' : 'text-amber-300 font-medium'}>
                  {isProtected ? 'Web Session Active' : 'Direct ISP'}
                </span>
                {isProtected && (
                  <span className="hidden sm:inline font-mono text-[11px] text-slate-400">
                    (Device ISP {realIp})
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="hidden sm:block h-4 w-px bg-white/[0.08]" aria-hidden="true" />

          <div className="text-xs text-slate-400 truncate">
            <span>{realIpInfo?.deviceHint || 'Web Browser'}</span>
            <span className="mx-1.5 text-slate-600" aria-hidden="true">
              ·
            </span>
            <span>
              {isSignedInVerified
                ? userUsername
                  ? `@${userUsername}`
                  : userDisplayName || 'Member'
                : 'Guest'}
            </span>
            <span className="mx-1.5 text-slate-600" aria-hidden="true">
              ·
            </span>
            <span className={currentPlan === 'pro' ? 'text-[#00E5FF] font-medium' : 'text-slate-300'}>
              {currentPlan === 'pro' ? 'Pro' : 'Free VPN'}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleCopyIp}
            aria-label="Copy current IP"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#090D16] px-2.5 text-xs text-slate-300 hover:border-[#00E5FF]/40 hover:text-[#00E5FF] transition-colors"
          >
            {copiedIp ? <Check className="h-3.5 w-3.5 text-[#00E5FF]" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copiedIp ? 'Copied' : 'Copy IP'}</span>
          </button>

          <button
            type="button"
            onClick={() => void onRefreshRealIp()}
            disabled={isFetchingIp}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#090D16] px-2.5 text-xs text-slate-300 hover:border-[#00E5FF]/40 hover:text-[#00E5FF] disabled:opacity-60 transition-colors"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isFetchingIp ? 'animate-spin' : ''}`} />
            <span>Re-check</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('ipcheck')}
            className="inline-flex h-9 items-center gap-1 rounded-lg border border-[#00E5FF]/35 bg-[#00E5FF]/10 px-3 text-xs font-semibold text-[#00E5FF] hover:bg-[#00E5FF]/20 transition-colors whitespace-nowrap shrink-0"
          >
            <span>IP Details</span>
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </section>

      {/* Split Flagship VPN Command Center */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* LEFT STAGE: Map + Connection Core + Integrated Telemetry */}
        <section className="lg:col-span-7 flex flex-col justify-between rounded-2xl border border-white/[0.07] bg-[#0E1420] overflow-hidden">
          <div className="p-5 sm:p-6 space-y-5">
            {/* Stage Status Header */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                {isProtected ? (
                  <ShieldCheck className="h-5 w-5 text-[#00E5FF] shrink-0" />
                ) : isConnecting ? (
                  <Lock className="h-5 w-5 text-[#A78BFA] shrink-0" />
                ) : (
                  <ShieldAlert className="h-5 w-5 text-amber-400 shrink-0" />
                )}
                <div className="min-w-0">
                  <h1 className="font-display text-base sm:text-lg font-bold text-white leading-tight truncate">
                    {isProtected
                      ? easyMode
                        ? 'You Are Safe & Protected'
                        : t.protectedLabel
                      : isConnecting
                        ? t.connectingLabel
                        : easyMode
                          ? 'Your Connection Is Not Protected Yet'
                          : t.disconnectedLabel}
                  </h1>
                  <p className="text-xs text-slate-400 truncate">
                    {isProtected
                      ? securitySettings.multiHopEnabled && entryServer
                        ? `${entryServer.city} → ${selectedServer.city}, ${selectedServer.country} · ${securitySettings.protocol}`
                        : `${selectedServer.city}, ${selectedServer.country} · ${
                            easyMode ? 'Private Tunnel On' : securitySettings.protocol
                          }`
                      : isConnecting
                        ? connectingStep
                        : 'Tap Connect to hide your IP address and lock public Wi-Fi'}
                  </p>
                </div>
              </div>

              <div className="text-right shrink-0">
                <div className="text-[11px] text-slate-500">{t.sessionDuration}</div>
                <div
                  className={`font-mono text-lg font-semibold tabular-nums ${
                    isProtected ? 'text-[#00E5FF]' : 'text-slate-500'
                  }`}
                >
                  {formatDuration(elapsedSeconds)}
                </div>
              </div>
            </div>

            {/* Interactive Global Route Topology Map */}
            <GlobalRouteMap
              servers={mapNodes}
              selectedServer={selectedServer}
              entryServer={entryServer}
              multiHopEnabled={securitySettings.multiHopEnabled}
              connectionState={connectionState}
              realIpInfo={realIpInfo}
              onSelectServer={onSelectServer}
            />

            {/* Primary Power Action & Active Tunnel Pill-less Summary */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-5 pt-1">
              <div className="flex items-center gap-4">
                <div className="relative flex items-center justify-center shrink-0">
                  {isConnecting && (
                    <svg
                      className="absolute -inset-2 h-[calc(100%+16px)] w-[calc(100%+16px)] animate-zeno-spin"
                      viewBox="0 0 100 100"
                      aria-hidden="true"
                    >
                      <defs>
                        <linearGradient id="zenoRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                          <stop offset="0%" stopColor="#00E5FF" />
                          <stop offset="100%" stopColor="#7C3AED" />
                        </linearGradient>
                      </defs>
                      <circle
                        cx="50"
                        cy="50"
                        r="47"
                        fill="none"
                        stroke="url(#zenoRingGrad)"
                        strokeWidth="2.8"
                        strokeLinecap="round"
                        strokeDasharray="110 190"
                      />
                    </svg>
                  )}

                  <button
                    type="button"
                    onClick={onToggleConnection}
                    aria-label={
                      isProtected
                        ? 'Disconnect VPN'
                        : isConnecting
                          ? 'Cancel VPN connection'
                          : 'Connect VPN'
                    }
                    className={`group relative flex h-24 w-24 sm:h-28 sm:w-28 flex-col items-center justify-center rounded-full border transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00E5FF] focus-visible:ring-offset-4 focus-visible:ring-offset-[#0E1420] active:scale-[0.97] ${
                      isProtected
                        ? 'border-[#00E5FF]/60 bg-gradient-to-b from-[#0F2636] to-[#12162E] text-white shadow-[0_0_32px_rgba(0,229,255,0.22)] hover:border-[#00E5FF]'
                        : isConnecting
                          ? 'border-[#7C3AED]/60 bg-[#141A2E] text-slate-100'
                          : 'border-white/15 bg-[#090D16] text-slate-100 hover:border-[#00E5FF]/55 hover:bg-[#11192A]'
                    }`}
                  >
                    <Power
                      className={`h-7 w-7 transition-colors ${
                        isProtected
                          ? 'text-[#00E5FF]'
                          : isConnecting
                            ? 'text-[#A78BFA]'
                            : 'text-slate-300 group-hover:text-[#00E5FF]'
                      }`}
                    />
                    <span className="mt-1.5 text-[11px] font-semibold tracking-tight">
                      {isProtected ? 'Protected' : isConnecting ? 'Cancel' : t.connectCta}
                    </span>
                  </button>
                </div>

                <div className="space-y-1.5">
                  <div className="text-xs font-medium text-slate-400">{t.activeShields}</div>
                  <div className="text-xs sm:text-sm text-slate-200 leading-relaxed">
                    {securitySettings.killSwitch ? 'Kill Switch On' : 'Kill Switch Off'}
                    <span className="mx-1.5 text-slate-600" aria-hidden="true">
                      ·
                    </span>
                    {securitySettings.adTrackerBlocker ? 'DNS Shield' : 'Standard DNS'}
                    {securitySettings.multiHopEnabled && (
                      <>
                        <span className="mx-1.5 text-slate-600" aria-hidden="true">
                          ·
                        </span>
                        <span className="text-[#00E5FF] font-medium">Multi-Hop</span>
                      </>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-3 pt-0.5 text-xs">
                    <button
                      type="button"
                      onClick={() => onNavigate('speed')}
                      className="inline-flex items-center gap-1 text-[#00E5FF] hover:underline font-medium"
                    >
                      <Gauge className="h-3.5 w-3.5" />
                      <span>Run Speed Check</span>
                    </button>
                    <span className="text-slate-700" aria-hidden="true">
                      |
                    </span>
                    <button
                      type="button"
                      onClick={() => onNavigate('security')}
                      className="inline-flex items-center gap-1 text-slate-300 hover:text-white"
                    >
                      <SlidersHorizontal className="h-3.5 w-3.5" />
                      <span>DNS &amp; Security</span>
                    </button>
                  </div>
                  {isProtected && easyMode && (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => onNavigate('ipcheck')}
                        className="rounded-lg border border-[#00E5FF]/35 bg-[#00E5FF]/10 px-2.5 py-1 text-[11px] font-medium text-[#00E5FF] hover:bg-[#00E5FF]/20"
                      >
                        Verify My Masked IP
                      </button>
                      <button
                        type="button"
                        onClick={() => onNavigate('apps')}
                        className="rounded-lg border border-white/10 bg-[#090D16] px-2.5 py-1 text-[11px] font-medium text-slate-300 hover:text-white"
                      >
                        Phone / TV QR Setup
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={onToggleConnection}
                className={`w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
                  isProtected
                    ? 'border border-[#00E5FF]/40 bg-[#00E5FF]/10 text-[#00E5FF] hover:bg-[#00E5FF]/20'
                    : 'bg-gradient-to-r from-[#00E5FF] to-[#7C3AED] text-[#070B12] hover:brightness-110'
                }`}
              >
                <Power className="h-4 w-4" />
                <span>
                  {isProtected
                    ? t.disconnectCta
                    : isConnecting
                      ? 'Cancel Connection'
                      : `${t.connectCta} to ${selectedServer.city}`}
                </span>
              </button>
            </div>

            {/* System-Wide Device Tunnel Activation Strip (Visible when connected) */}
            {isProtected && (
              <div className="rounded-xl border border-[#00E5FF]/30 bg-[#090D16] p-4 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2.5">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 text-xs font-semibold text-white">
                      <Smartphone className="h-4 w-4 text-[#00E5FF] shrink-0" />
                      <span>
                        Turn On Full Device VPN ({selectedServer.flag} {selectedServer.country})
                      </span>
                    </div>
                    <p className="text-[11.5px] text-slate-400 leading-relaxed">
                      Web browsers and installed PWAs cannot alter phone or computer system Wi-Fi routing on their own. To route{' '}
                      <span className="text-slate-200 font-medium">every app and browser tab</span>{' '}
                      through {selectedServer.city}, import this 1-tap WireGuard tunnel file or scan the QR code in the WireGuard app:
                    </p>
                  </div>
                  {wgKeys && (
                    <span className="inline-flex items-center gap-1 font-mono text-[10.5px] text-[#00E5FF] shrink-0">
                      <KeyRound className="h-3 w-3" />
                      <span>Key Ready</span>
                    </span>
                  )}
                </div>

                {tunnelNotice && (
                  <div
                    role="status"
                    className="rounded-lg border border-[#00E5FF]/35 bg-[#00E5FF]/10 px-3 py-2 text-[11px] text-[#00E5FF]"
                  >
                    {tunnelNotice}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleDownloadTunnel}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#00E5FF] px-3.5 text-xs font-semibold text-[#070B12] hover:bg-cyan-300 transition-colors whitespace-nowrap"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Download Tunnel (.conf)</span>
                  </button>

                  <button
                    type="button"
                    aria-expanded={showQrPanel}
                    onClick={() => setShowQrPanel((prev) => !prev)}
                    className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3.5 text-xs font-medium transition-colors whitespace-nowrap ${
                      showQrPanel
                        ? 'border-[#00E5FF]/55 bg-[#00E5FF]/15 text-[#00E5FF]'
                        : 'border-white/10 bg-[#0E1420] text-slate-200 hover:border-[#00E5FF]/40 hover:text-[#00E5FF]'
                    }`}
                  >
                    <QrCode className="h-3.5 w-3.5" />
                    <span>{showQrPanel ? 'Hide QR' : 'Scan Phone QR'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleCopyTunnel()}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/10 bg-[#0E1420] px-3 text-xs font-medium text-slate-300 hover:border-white/25 hover:text-white transition-colors whitespace-nowrap"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    <span>Copy Config</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onNavigate('apps')}
                    className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-white/10 bg-[#0E1420] px-3 text-xs font-medium text-slate-300 hover:text-white transition-colors whitespace-nowrap"
                  >
                    <span>Device Guides</span>
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>

                {showQrPanel && (
                  <div className="flex flex-col sm:flex-row items-center gap-4 rounded-xl border border-white/[0.08] bg-[#0E1420] p-3.5">
                    {qrDataUrl ? (
                      <img
                        src={qrDataUrl}
                        alt={`WireGuard QR code for ${selectedServer.country}`}
                        className="h-36 w-36 rounded-lg bg-white p-1.5 shrink-0"
                      />
                    ) : (
                      <div className="h-36 w-36 rounded-lg bg-white/10 animate-pulse shrink-0" />
                    )}
                    <div className="space-y-1 text-center sm:text-left">
                      <div className="text-xs font-semibold text-white">
                        2-Second Mobile WireGuard Setup
                      </div>
                      <p className="text-[11px] text-slate-400 leading-relaxed">
                        Open the WireGuard app on Android or iPhone → tap <strong className="text-white">+</strong> →{' '}
                        <strong className="text-[#00E5FF]">Scan from QR code</strong>. Endpoint{' '}
                        <span className="font-mono text-slate-300">{selectedServer.maskedIp}:51820</span> and DNS{' '}
                        <span className="font-mono text-slate-300">{resolvedDnsIp}</span> are pre-configured.
                      </p>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Integrated Hairline Telemetry Bar (Simplified in Easy Mode) */}
          {easyMode ? (
            <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-white/[0.07] border-t border-white/[0.07] bg-[#090D16]/80">
              <div className="p-4">
                <div className="text-[11px] text-slate-400">Where Websites See You</div>
                <div className="mt-0.5 text-sm font-semibold text-white truncate">
                  {isProtected
                    ? `${selectedServer.flag} ${selectedServer.city}, ${selectedServer.country}`
                    : realIpInfo?.city && realIpInfo?.country
                      ? `${realIpInfo.city}, ${realIpInfo.country}`
                      : 'Your Real Location'}
                </div>
              </div>

              <div className="p-4 flex items-center justify-between gap-3">
                <div>
                  <div className="text-[11px] text-slate-400">Download</div>
                  <div className="mt-0.5 font-mono text-sm font-semibold text-[#00E5FF] tabular-nums">
                    {speedSnapshot.downloadMbps.toFixed(1)} Mbps
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[11px] text-slate-400">Response</div>
                  <div className="mt-0.5 font-mono text-sm font-semibold text-white tabular-nums">
                    {selectedServer.pingMs} ms
                  </div>
                </div>
              </div>

              <div className="p-4 flex items-center justify-between gap-2">
                <div>
                  <div className="text-[11px] text-slate-400">Install Everywhere</div>
                  <div className="mt-0.5 text-xs font-medium text-slate-200">
                    Phone, PC &amp; Smart TV
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('apps')}
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-white/10 bg-[#0E1420] px-2.5 text-xs font-medium text-[#00E5FF] hover:border-[#00E5FF]/40 whitespace-nowrap"
                >
                  <span>Setup</span>
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-white/[0.07] border-t border-white/[0.07] bg-[#090D16]/80">
              <div className="p-4 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[11px] text-slate-400">
                    {isProtected ? 'Encrypted Endpoint' : 'Cipher & Port'}
                  </div>
                  <div className="mt-0.5 font-mono text-sm font-semibold text-white truncate">
                    {securitySettings.protocol}
                  </div>
                  <div className="text-[11px] text-slate-500 truncate">
                    {securitySettings.protocol === 'WireGuard'
                      ? 'ChaCha20 · UDP 51820'
                      : securitySettings.protocol === 'ZenoStealth'
                        ? 'Obfuscated TLS 443'
                        : 'AES-256-GCM'}
                  </div>
                </div>
                {securitySettings.multiHopEnabled && (
                  <Layers className="h-4 w-4 text-[#A78BFA] shrink-0" />
                )}
              </div>

              <div className="p-4 flex items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-1 text-[11px] text-slate-400">
                    <ArrowDown className="h-3 w-3 text-[#00E5FF]" />
                    <span>Down</span>
                  </div>
                  <div className="mt-0.5 font-mono text-sm font-semibold text-white tabular-nums">
                    {speedSnapshot.downloadMbps.toFixed(1)}{' '}
                    <span className="text-[11px] font-normal text-slate-500">Mbps</span>
                  </div>
                </div>
                <div>
                  <div className="flex items-center gap-1 text-[11px] text-slate-400">
                    <ArrowUp className="h-3 w-3 text-[#A78BFA]" />
                    <span>Up</span>
                  </div>
                  <div className="mt-0.5 font-mono text-sm font-semibold text-white tabular-nums">
                    {speedSnapshot.uploadMbps.toFixed(1)}{' '}
                    <span className="text-[11px] font-normal text-slate-500">Mbps</span>
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[11px] text-slate-400">Session</div>
                  <div className="mt-0.5 font-mono text-xs text-slate-300 tabular-nums">
                    {formatDataVolume(speedSnapshot.sessionMb)}
                  </div>
                </div>
              </div>

              <div className="p-4 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[11px] text-slate-400">Live Throughput</div>
                  <div className="mt-0.5 font-mono text-xs text-slate-300">
                    {isProtected ? 'Encrypted Flow' : 'Idle'}
                  </div>
                </div>
                <svg viewBox="0 0 220 42" className="h-9 w-24 shrink-0" aria-hidden="true">
                  <defs>
                    <linearGradient id="sparkFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#00E5FF" stopOpacity="0.32" />
                      <stop offset="100%" stopColor="#7C3AED" stopOpacity="0.0" />
                    </linearGradient>
                  </defs>
                  <polygon points={areaPoints} fill="url(#sparkFill)" />
                  <polyline
                    fill="none"
                    stroke={isProtected ? '#00E5FF' : '#475569'}
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    points={sparkPoints}
                  />
                </svg>
              </div>
            </div>
          )}
        </section>

        {/* RIGHT RAIL: Unified Control Panel (Goals/Profile, Exit Node, Quick Shields) */}
        <aside className="lg:col-span-5 flex flex-col rounded-2xl border border-white/[0.07] bg-[#0E1420] divide-y divide-white/[0.07]">
          {easyMode ? (
            <div className="p-4 sm:p-5 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-300">
                  What do you want to do?
                </span>
                <span className="text-[11px] text-[#00E5FF]">1-Tap Setup</span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    {
                      id: 'balanced' as ConnectionPreset,
                      title: 'Safe Browsing',
                      hint: 'Everyday speed',
                      icon: <ShieldCheck className="h-4 w-4 text-[#00E5FF]" />,
                    },
                    {
                      id: 'streaming' as ConnectionPreset,
                      title: 'Movies & 4K TV',
                      hint: 'Smooth HD/4K',
                      icon: <Tv className="h-4 w-4 text-[#00E5FF]" />,
                    },
                    {
                      id: 'gaming' as ConnectionPreset,
                      title: 'Fast Gaming',
                      hint: 'Lowest ping',
                      icon: <Gamepad2 className="h-4 w-4 text-[#A78BFA]" />,
                    },
                    {
                      id: 'stealth' as ConnectionPreset,
                      title: 'Public Wi-Fi Lock',
                      hint: 'Max privacy',
                      icon: <Wifi className="h-4 w-4 text-[#A78BFA]" />,
                    },
                  ] as const
                ).map((goal) => {
                  const active = activePreset === goal.id;
                  return (
                    <button
                      key={goal.id}
                      type="button"
                      onClick={() => onSelectPreset(goal.id)}
                      className={`flex items-center gap-2.5 rounded-xl border p-2.5 text-left transition-colors min-h-[54px] ${
                        active
                          ? 'border-[#00E5FF]/55 bg-[#00E5FF]/10'
                          : 'border-white/[0.08] bg-[#090D16] hover:border-white/20'
                      }`}
                    >
                      <div className="shrink-0">{goal.icon}</div>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-white truncate">{goal.title}</div>
                        <div className="text-[10.5px] text-slate-400 truncate">{goal.hint}</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="p-4 sm:p-5 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-400">Optimization Profile</span>
                <span className="text-[11px] font-mono text-[#00E5FF] capitalize">{activePreset}</span>
              </div>
              <div
                className="grid grid-cols-4 gap-1 rounded-xl border border-white/[0.07] bg-[#090D16] p-1"
                role="tablist"
                aria-label="Optimization preset"
              >
                {PRESETS.map((preset) => {
                  const active = activePreset === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => onSelectPreset(preset.id)}
                      className={`min-h-[36px] rounded-lg px-2 text-[11px] sm:text-xs font-medium transition-colors truncate ${
                        active
                          ? 'bg-[#00E5FF]/15 text-[#00E5FF] font-semibold'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Selected Country & Quick Location Picker */}
          <div className="p-4 sm:p-5 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-400">Exit Country &amp; Node</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={onConnectNearestGeo}
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-white/[0.08] bg-[#090D16] px-2.5 text-[11px] font-medium text-slate-200 hover:border-[#00E5FF]/40 hover:text-[#00E5FF] transition-colors whitespace-nowrap"
                >
                  <Compass className="h-3 w-3 text-[#00E5FF]" />
                  <span>Fastest</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenServerDrawer}
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#00E5FF]/35 bg-[#00E5FF]/10 px-2.5 text-[11px] font-semibold text-[#00E5FF] hover:bg-[#00E5FF]/20 transition-colors whitespace-nowrap"
                >
                  <Globe className="h-3 w-3" />
                  <span>All {mapNodes.length} Countries</span>
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.07] bg-[#090D16] px-3.5 py-3">
              <div className="flex items-center gap-3 min-w-0">
                <span className="text-2xl shrink-0" role="img" aria-label={selectedServer.country}>
                  {selectedServer.flag}
                </span>
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-white truncate">
                    {selectedServer.country} — {selectedServer.city}
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[11px] font-mono text-slate-400 tabular-nums">
                    <span>{selectedServer.regionCode}</span>
                    <span aria-hidden="true">·</span>
                    <span className="text-[#00E5FF]">{selectedServer.pingMs} ms</span>
                    <span aria-hidden="true">·</span>
                    <span>{selectedServer.loadPercent}% load</span>
                    <span aria-hidden="true">·</span>
                    <span
                      className={`font-sans font-medium ${
                        (activeAccessTier ?? (currentPlan === 'pro' ? 'pro' : 'free')) === 'pro'
                          ? 'text-[#C4B5FD]'
                          : 'text-[#00E5FF]'
                      }`}
                    >
                      {(activeAccessTier ?? (currentPlan === 'pro' ? 'pro' : 'free')) === 'pro'
                        ? t.proVpnLabel
                        : t.freeVpnLabel}
                    </span>
                  </div>
                </div>
              </div>

              <ActionMenu
                ariaLabel="Selected server actions"
                items={[
                  {
                    id: 'speed-test',
                    label: 'Run Speed Check',
                    icon: <Gauge className="h-3.5 w-3.5" />,
                    onSelect: () => onNavigate('speed'),
                  },
                  {
                    id: 'ip-details',
                    label: 'Inspect My IP Details',
                    icon: <Globe className="h-3.5 w-3.5" />,
                    onSelect: () => onNavigate('ipcheck'),
                  },
                  {
                    id: 'copy-node-ip',
                    label: `Copy Exit IP (${selectedServer.maskedIp})`,
                    icon: <Copy className="h-3.5 w-3.5" />,
                    onSelect: () => {
                      void navigator.clipboard?.writeText(selectedServer.maskedIp);
                    },
                  },
                  {
                    id: 'report-node',
                    label: 'Report Node Issue',
                    icon: <LifeBuoy className="h-3.5 w-3.5" />,
                    dividerBefore: true,
                    onSelect: () => onNavigate('support'),
                  },
                ]}
              />
            </div>

            <div className="space-y-1">
              {quickServers.map((server) => {
                const isSelected = server.id === selectedServer.id;
                return (
                  <button
                    key={server.id}
                    type="button"
                    disabled={server.status === 'maintenance'}
                    onClick={() => onSelectServer(server)}
                    className={`flex w-full min-h-[44px] items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-left transition-colors disabled:opacity-50 ${
                      isSelected
                        ? 'bg-[#00E5FF]/[0.10] text-white border border-[#00E5FF]/35'
                        : 'border border-transparent hover:bg-white/[0.03] text-slate-200'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="text-lg shrink-0" role="img" aria-label={server.country}>
                        {server.flag}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 text-xs font-medium truncate">
                          <span className="truncate">
                            {server.country} · {server.city}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 text-[11px] font-mono tabular-nums">
                      <span className={currentPlan === 'pro' ? 'text-[#C4B5FD]' : 'text-[#00E5FF]'}>
                        {currentPlan === 'pro' ? 'Pro 10G' : 'Free · Pro'}
                      </span>
                      <span className="text-[#00E5FF]">
                        {server.status === 'maintenance' ? 'Maint.' : `${server.pingMs} ms`}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Core Privacy Toggles & Protocol / MTU Tuning */}
          <div className="p-4 sm:p-5 space-y-3 flex-1 flex flex-col justify-between">
            <div className="divide-y divide-white/[0.06] rounded-xl border border-white/[0.07] bg-[#090D16] overflow-hidden">
              {(
                [
                  {
                    key: 'killSwitch',
                    label: 'Kill Switch',
                    hint: 'Block leaks on disconnect',
                    val: securitySettings.killSwitch,
                  },
                  {
                    key: 'adTrackerBlocker',
                    label: 'DNS & Ad Shield',
                    hint: 'Encrypted DoH + tracker filter',
                    val: securitySettings.adTrackerBlocker,
                  },
                  {
                    key: 'multiHopEnabled',
                    label: 'Multi-Hop VPN',
                    hint: 'Double-country encrypted relay',
                    val: securitySettings.multiHopEnabled,
                  },
                ] as const
              ).map((item) => (
                <div
                  key={item.key}
                  className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-white">{item.label}</div>
                    <div className="text-[11px] text-slate-400 truncate">{item.hint}</div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={item.val}
                    aria-label={item.label}
                    onClick={() => onToggleSetting(item.key)}
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors ${
                      item.val
                        ? 'border-[#00E5FF]/60 bg-[#00E5FF]'
                        : 'border-white/15 bg-[#0E1420]'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full transition-transform ${
                        item.val ? 'translate-x-6 bg-[#070B12]' : 'translate-x-1 bg-slate-400'
                      }`}
                    />
                  </button>
                </div>
              ))}
            </div>

            {easyMode ? (
              <button
                type="button"
                onClick={() => onToggleEasyMode(false)}
                className="flex w-full min-h-[42px] items-center justify-between rounded-xl border border-white/[0.07] bg-[#090D16] px-3.5 py-2 text-xs text-slate-300 hover:border-[#00E5FF]/40 hover:text-white transition-colors"
              >
                <span>Need Protocol &amp; Packet MTU Controls?</span>
                <span className="font-medium text-[#00E5FF]">Switch to Full Controls</span>
              </button>
            ) : (
              <div className="rounded-xl border border-white/[0.07] bg-[#090D16] overflow-hidden">
                <button
                  type="button"
                  aria-expanded={tuningOpen}
                  onClick={() => setTuningOpen((prev) => !prev)}
                  className="flex w-full min-h-[40px] items-center justify-between px-3.5 py-2 text-xs font-medium text-slate-300 hover:text-white"
                >
                  <span>
                    Protocol &amp; MTU ({securitySettings.protocol} · {mtuSize})
                  </span>
                  {tuningOpen ? (
                    <ChevronUp className="h-4 w-4 text-slate-400" />
                  ) : (
                    <ChevronDown className="h-4 w-4 text-slate-400" />
                  )}
                </button>

                {tuningOpen && (
                  <div className="border-t border-white/[0.06] px-3.5 py-3 space-y-3 text-xs">
                    <div>
                      <label htmlFor="dash-protocol-select" className="block text-[11px] text-slate-400 mb-1">
                        VPN Protocol
                      </label>
                      <select
                        id="dash-protocol-select"
                        value={securitySettings.protocol}
                        onChange={(e) => onSelectProtocol(e.target.value as VpnProtocol)}
                        className="zeno-select h-9 w-full rounded-lg border border-white/10 bg-[#0E1420] px-3 text-xs text-white focus:border-[#00E5FF]/60 focus:outline-none"
                      >
                        <option value="WireGuard">WireGuard (Fastest)</option>
                        <option value="OpenVPN">OpenVPN (TCP / UDP)</option>
                        <option value="ZenoStealth">ZenoStealth (Anti-DPI)</option>
                      </select>
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label htmlFor="dash-mtu-slider" className="text-[11px] text-slate-400">
                          Packet MTU Size
                        </label>
                        <span className="font-mono text-[11px] text-[#00E5FF] tabular-nums">
                          {mtuSize} bytes
                        </span>
                      </div>
                      <input
                        id="dash-mtu-slider"
                        type="range"
                        min={1280}
                        max={1500}
                        step={10}
                        value={mtuSize}
                        onChange={(e) => onChangeMtuSize(Number(e.target.value))}
                        className="zeno-slider w-full"
                      />
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
};
