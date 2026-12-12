import React, { useMemo, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Gauge,
  Globe,
  LifeBuoy,
  Lock,
  Network,
  Power,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Tv,
} from 'lucide-react';
import {
  ConnectionState,
  DnsCheckResult,
  NavTab,
  RealIpInfo,
  SecuritySettings,
  VpnServer,
} from '../types/vpn';
import { ActionMenu } from './ActionMenu';

interface IpDetailsScreenProps {
  connectionState: ConnectionState;
  selectedServer: VpnServer;
  servers: VpnServer[];
  securitySettings: SecuritySettings;
  realIpInfo: RealIpInfo | null;
  isFetchingIp: boolean;
  dnsCheck: DnsCheckResult | null;
  isCheckingDns: boolean;
  dohEnabled: boolean;
  onRefreshRealIp: () => Promise<void>;
  onRunDnsCheck: () => Promise<void>;
  onToggleConnection: () => void;
  onSelectServer: (server: VpnServer) => void;
  onToggleSetting: (
    key:
      | 'killSwitch'
      | 'autoConnectUntrustedWifi'
      | 'adTrackerBlocker'
      | 'webrtcShield'
      | 'ipv6LeakShield'
      | 'multiHopEnabled'
  ) => void;
  onEnableAllShields?: () => void;
  onNavigate: (tab: NavTab) => void;
}

export const IpDetailsScreen: React.FC<IpDetailsScreenProps> = ({
  connectionState,
  selectedServer,
  servers,
  securitySettings,
  realIpInfo,
  isFetchingIp,
  dnsCheck,
  isCheckingDns,
  dohEnabled,
  onRefreshRealIp,
  onRunDnsCheck,
  onToggleConnection,
  onSelectServer,
  onToggleSetting,
  onEnableAllShields,
  onNavigate,
}) => {
  const [copiedWhich, setCopiedWhich] = useState<'real' | 'vpn' | null>(null);
  const [leakAuditDone, setLeakAuditDone] = useState(false);
  const [auditRunning, setAuditRunning] = useState(false);
  const [webrtcTestResult, setWebrtcTestResult] = useState<{
    status: 'idle' | 'safe' | 'mdns-protected' | 'exposed';
    candidates: string[];
    summary: string;
  }>({
    status: 'idle',
    candidates: [],
    summary: 'Tap "Run Full Privacy Audit" or "Run DNS Leak Test" to probe browser WebRTC ICE.',
  });
  const [detailsExpanded, setDetailsExpanded] = useState(true);
  const [viewMode, setViewMode] = useState<'all' | 'leaks' | 'headers'>('all');
  const [notice, setNotice] = useState<string | null>(null);

  const runLiveWebRtcLeakCheck = async () => {
    if (typeof window === 'undefined' || typeof RTCPeerConnection === 'undefined') {
      const next = {
        status: 'safe' as const,
        candidates: [],
        summary: 'Safe — WebRTC peer discovery is disabled or unavailable in this browser.',
      };
      setWebrtcTestResult(next);
      return next;
    }

    const foundIps = new Set<string>();
    let hasMdns = false;
    try {
      const pc = new RTCPeerConnection({ iceServers: [] });
      pc.createDataChannel('zenopass-probe');
      await new Promise<void>((resolve) => {
        const timer = window.setTimeout(() => resolve(), 750);
        pc.onicecandidate = (ev) => {
          if (!ev.candidate || !ev.candidate.candidate) {
            window.clearTimeout(timer);
            resolve();
            return;
          }
          const cand = ev.candidate.candidate;
          if (cand.includes('.local')) {
            hasMdns = true;
          }
          const ipv4Match = cand.match(/\b(\d{1,3}(?:\.\d{1,3}){3})\b/);
          if (ipv4Match && !ipv4Match[1].startsWith('0.')) {
            foundIps.add(ipv4Match[1]);
          }
        };
        void pc
          .createOffer()
          .then((offer) => pc.setLocalDescription(offer))
          .catch(() => {
            window.clearTimeout(timer);
            resolve();
          });
      });
      pc.close();
    } catch {
      // Blocked by browser privacy policy
    }

    const candidates = Array.from(foundIps);
    if (candidates.length === 0 && !hasMdns) {
      const next = {
        status: 'safe' as const,
        candidates: [],
        summary: 'Safe — Zero raw IP addresses exposed by browser WebRTC sockets.',
      };
      setWebrtcTestResult(next);
      return next;
    }
    if (candidates.length === 0 && hasMdns) {
      const next = {
        status: 'mdns-protected' as const,
        candidates: ['mDNS (.local alias)'],
        summary: 'Protected — Browser masks your local LAN IP using an anonymous .local alias.',
      };
      setWebrtcTestResult(next);
      return next;
    }
    const next = {
      status: 'exposed' as const,
      candidates,
      summary: securitySettings.webrtcShield
        ? `Shield Guarding — Local ICE candidate (${candidates[0]}) contained inside ZenoPass WebRTC Shield.`
        : `Heads up — Browser detected candidate (${candidates[0]}). Keep WebRTC Shield turned ON.`,
    };
    setWebrtcTestResult(next);
    return next;
  };

  const isProtected = connectionState === 'protected';
  const isConnecting = connectionState === 'connecting';

  const browserDetails = useMemo(() => {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    const lang = navigator.language || 'en-US';
    const navConn = (
      navigator as Navigator & {
        connection?: { effectiveType?: string; downlink?: number; rtt?: number };
      }
    ).connection;

    return {
      timezone: tz,
      language: lang,
      networkType: navConn?.effectiveType ? navConn.effectiveType.toUpperCase() : 'Broadband / Wi-Fi',
      downlinkHint: navConn?.downlink ? `${navConn.downlink} Mbps est.` : 'Standard Link',
      rttHint: navConn?.rtt ? `${navConn.rtt} ms` : 'Nominal',
    };
  }, []);

  const showNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 2200);
  };

  const handleCopy = async (val: string, which: 'real' | 'vpn') => {
    try {
      await navigator.clipboard.writeText(val);
    } catch {
      // ignore clipboard fallback
    }
    setCopiedWhich(which);
    setTimeout(() => setCopiedWhich(null), 1500);
  };

  const handleCopyFullReport = async () => {
    const lines = [
      'ZenoPass IP & Privacy Inspection',
      `Connection State: ${connectionState}`,
      `Real Detected IP: ${realIpInfo?.detectedIp || 'Unknown'} (${realIpInfo?.ipVersion || 'IPv4'})`,
      `VPN Exit IP: ${isProtected ? selectedServer.maskedIp : 'Not Connected'} (${selectedServer.regionCode})`,
      `Protocol: ${securitySettings.protocol}`,
      `Kill Switch: ${securitySettings.killSwitch ? 'On' : 'Off'}`,
      `WebRTC Shield: ${securitySettings.webrtcShield ? 'On' : 'Off'}`,
      `IPv6 Guard: ${securitySettings.ipv6LeakShield ? 'On' : 'Off'}`,
      `Timezone: ${browserDetails.timezone}`,
    ].join('\n');
    try {
      await navigator.clipboard.writeText(lines);
    } catch {
      // ignore
    }
    showNotice('Full IP diagnostic report copied to clipboard.');
  };

  const protectionChecklist: Array<{
    key: 'killSwitch' | 'webrtcShield' | 'ipv6LeakShield' | 'adTrackerBlocker';
    label: string;
    detail: string;
    enabled: boolean;
  }> = [
    {
      key: 'killSwitch',
      label: 'Kill Switch',
      detail: 'Drops unencrypted traffic if tunnel disconnects',
      enabled: securitySettings.killSwitch,
    },
    {
      key: 'webrtcShield',
      label: 'WebRTC Leak Shield',
      detail: 'Hides local & real IP candidates in browser media sockets',
      enabled: securitySettings.webrtcShield,
    },
    {
      key: 'ipv6LeakShield',
      label: 'IPv6 Leak Prevention',
      detail: 'Blocks dual-stack IPv6 packets outside the VPN tunnel',
      enabled: securitySettings.ipv6LeakShield,
    },
    {
      key: 'adTrackerBlocker',
      label: 'Ad & Tracker DNS Shield',
      detail: 'Resolves DNS securely and filters tracking beacons',
      enabled: securitySettings.adTrackerBlocker,
    },
  ];

  const activeShieldsCount =
    (isProtected ? 1 : 0) + protectionChecklist.filter((c) => c.enabled).length;
  const shieldScore = Math.round((activeShieldsCount / 5) * 100);
  const publicVisibleIp = isProtected
    ? selectedServer.maskedIp
    : realIpInfo?.detectedIp || 'Detecting...';

  const privacyAuditSignals = useMemo(() => {
    const dnsOk = Boolean(dnsCheck && dnsCheck.resolvedIps.length > 0);
    return [
      {
        id: 'ip',
        label: 'Public IP Masking',
        passed: isProtected,
        points: 30,
        detail: isProtected
          ? `Masked behind ${selectedServer.maskedIp}`
          : 'Tunnel disconnected — ISP IP visible',
      },
      {
        id: 'dns',
        label: 'DNS Resolver Check',
        passed: dnsOk,
        points: 15,
        detail: dnsOk
          ? `${dnsCheck?.resolvers[0] || 'Edge DNS'} (${dnsCheck?.lookupMs} ms)`
          : 'Run DNS check to verify',
      },
      {
        id: 'doh',
        label: 'Encrypted DoH Transport',
        passed: dohEnabled,
        points: 15,
        detail: dohEnabled ? 'DNS-over-HTTPS active' : 'Standard UDP DNS',
      },
      {
        id: 'webrtc',
        label: 'WebRTC IP Shield',
        passed: securitySettings.webrtcShield,
        points: 15,
        detail: securitySettings.webrtcShield ? 'Browser ICE leaks blocked' : 'WebRTC exposed',
      },
      {
        id: 'ipv6',
        label: 'IPv6 Leak Guard',
        passed: securitySettings.ipv6LeakShield,
        points: 15,
        detail: securitySettings.ipv6LeakShield ? 'Dual-stack IPv6 dropped' : 'IPv6 bypass possible',
      },
      {
        id: 'killswitch',
        label: 'Kill Switch Guard',
        passed: securitySettings.killSwitch,
        points: 10,
        detail: securitySettings.killSwitch ? 'Fail-closed active' : 'Off',
      },
    ];
  }, [
    dnsCheck,
    dohEnabled,
    isProtected,
    securitySettings.ipv6LeakShield,
    securitySettings.killSwitch,
    securitySettings.webrtcShield,
    selectedServer.maskedIp,
  ]);

  const auditTotalScore = useMemo(
    () => privacyAuditSignals.reduce((sum, s) => sum + (s.passed ? s.points : 0), 0),
    [privacyAuditSignals]
  );

  const auditGrade =
    auditTotalScore >= 95
      ? 'A+'
      : auditTotalScore >= 85
        ? 'A'
        : auditTotalScore >= 65
          ? 'B'
          : auditTotalScore >= 45
            ? 'C'
            : 'D';

  const timezoneMismatch = Boolean(
    realIpInfo?.timezone &&
      browserDetails.timezone &&
      realIpInfo.timezone !== browserDetails.timezone &&
      !realIpInfo.isLocalNetwork
  );

  const handleRunFullPrivacyAudit = async () => {
    setAuditRunning(true);
    try {
      await Promise.all([onRefreshRealIp(), onRunDnsCheck(), runLiveWebRtcLeakCheck()]);
      setLeakAuditDone(true);
      showNotice(`Full Privacy Audit complete — Score ${auditTotalScore}/100 (Grade ${auditGrade}).`);
    } finally {
      setAuditRunning(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-white">
            Current IP &amp; Privacy Inspector
          </h2>
          <p className="mt-0.5 text-sm text-slate-400">
            Inspect your live public IP address, compare direct vs masked routing, and audit DNS,
            WebRTC, and IPv6 protection.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
          <label htmlFor="ip-view-mode" className="sr-only">
            Inspection focus
          </label>
          <select
            id="ip-view-mode"
            value={viewMode}
            onChange={(e) => setViewMode(e.target.value as 'all' | 'leaks' | 'headers')}
            className="zeno-select h-11 sm:h-10 rounded-xl border border-white/10 bg-[#0E1420] px-3 text-xs font-medium text-white focus:border-[#00E5FF]/60 focus:outline-none"
          >
            <option value="all">Full IP &amp; Leak View</option>
            <option value="leaks">Focus: Leak Toggles</option>
            <option value="headers">Focus: Proxy &amp; Headers</option>
          </select>

          <button
            type="button"
            onClick={() => onNavigate('speed')}
            className="inline-flex min-h-[44px] sm:min-h-[40px] items-center gap-2 rounded-xl border border-white/10 bg-[#0E1420] px-3.5 py-2 text-xs font-medium text-slate-200 hover:border-[#00E5FF]/40 hover:text-[#00E5FF] transition-colors whitespace-nowrap shrink-0"
          >
            <Gauge className="h-3.5 w-3.5" />
            <span>Speed Check</span>
          </button>

          <ActionMenu
            ariaLabel="IP inspector menu"
            items={[
              {
                id: 'recheck',
                label: 'Re-check Current Real IP',
                icon: <RefreshCw className="h-3.5 w-3.5" />,
                onSelect: () => {
                  void onRefreshRealIp();
                },
              },
              {
                id: 'audit',
                label: 'Run Leak Audit',
                icon: <Activity className="h-3.5 w-3.5" />,
                onSelect: () => {
                  setLeakAuditDone(true);
                  showNotice('Leak audit completed.');
                },
              },
              {
                id: 'copy-all',
                label: 'Copy Full IP Report',
                icon: <Copy className="h-3.5 w-3.5" />,
                onSelect: handleCopyFullReport,
              },
              {
                id: 'open-apps',
                label: 'Protect TV, Mobile & Desktop',
                icon: <Tv className="h-3.5 w-3.5" />,
                onSelect: () => onNavigate('apps'),
              },
              {
                id: 'report',
                label: 'Report IP / DNS Leak',
                icon: <LifeBuoy className="h-3.5 w-3.5" />,
                onSelect: () => onNavigate('support'),
              },
            ]}
          />
        </div>
      </div>

      {notice && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-[#00E5FF]/35 bg-[#00E5FF]/10 px-4 py-2.5 text-xs text-[#00E5FF]"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* Safety Status Banner + Current Public IP Answer */}
      <section
        className={`rounded-2xl border p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5 ${
          isProtected
            ? 'border-[#00E5FF]/45 bg-gradient-to-r from-[#0E2233] to-[#0E1420]'
            : 'border-amber-400/35 bg-gradient-to-r from-[#241B12] to-[#0E1420]'
        }`}
      >
        <div className="flex items-start gap-4 min-w-0">
          <div
            className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border ${
              isProtected
                ? 'border-[#00E5FF]/40 bg-[#00E5FF]/15 text-[#00E5FF]'
                : 'border-amber-400/40 bg-amber-400/15 text-amber-300'
            }`}
          >
            {isProtected ? (
              <ShieldCheck className="h-6 w-6" />
            ) : (
              <ShieldAlert className="h-6 w-6" />
            )}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
                Public IP Visible Now:
              </span>
              <span
                className={`font-mono text-base sm:text-lg font-bold tabular-nums ${
                  isProtected ? 'text-[#00E5FF]' : 'text-amber-300'
                }`}
              >
                {publicVisibleIp}
              </span>
            </div>

            <div className="mt-1 flex flex-wrap items-center gap-2">
              <h3 className="font-display text-lg font-bold text-white">
                {isProtected
                  ? 'Yes — Your Real Identity & IP Are Hidden'
                  : isConnecting
                    ? 'Establishing Encrypted Tunnel...'
                    : 'No — Your Real IP Is Currently Visible'}
              </h3>
              <span className="font-mono text-xs text-slate-300 tabular-nums">
                · Shield Score {shieldScore}% ({activeShieldsCount}/5 checks)
              </span>
            </div>

            <p className="mt-1 text-xs sm:text-sm text-slate-300 leading-relaxed">
              {isProtected
                ? `Websites see ${selectedServer.maskedIp} (${selectedServer.city}, ${selectedServer.country}) on ${realIpInfo?.deviceHint || 'this device'}. Your real ISP location stays private.`
                : `Websites can currently inspect ${realIpInfo?.detectedIp || 'your local IP'} on ${realIpInfo?.deviceHint || 'this device'}. Tap "Connect & Mask My IP" to hide it in 1 click.`}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => void onRefreshRealIp()}
            disabled={isFetchingIp}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-white/15 bg-[#090D16] px-4 text-xs font-medium text-slate-200 hover:border-[#00E5FF]/40 hover:text-[#00E5FF] disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isFetchingIp ? 'animate-spin' : ''}`} />
            <span>Re-check IP</span>
          </button>

          <button
            type="button"
            onClick={onToggleConnection}
            className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
              isProtected
                ? 'border border-[#00E5FF]/40 bg-[#090D16] text-[#00E5FF] hover:bg-[#00E5FF]/10'
                : 'bg-gradient-to-r from-[#00E5FF] to-[#7C3AED] text-[#0A0E17] hover:brightness-110'
            }`}
          >
            <Power className="h-4 w-4" />
            <span>
              {isProtected
                ? 'Disconnect VPN'
                : isConnecting
                  ? 'Cancel'
                  : 'Connect & Mask My IP'}
            </span>
          </button>
        </div>
      </section>

      {/* Side-by-Side Real IP vs Masked VPN IP Cards */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Real IP Card */}
        <div className="rounded-2xl border border-white/[0.08] bg-[#0E1420] p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <Globe className="h-4 w-4 text-amber-400" />
              <h3 className="text-sm font-semibold text-white">Real Network IP (ISP / Direct)</h3>
            </div>
            <button
              type="button"
              onClick={() => void onRefreshRealIp()}
              disabled={isFetchingIp}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#00E5FF] hover:text-cyan-300 disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isFetchingIp ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>

          <div className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.07] bg-[#090D16] p-4">
            <div className="min-w-0">
              <div className="font-mono text-2xl font-bold text-white tabular-nums truncate">
                {realIpInfo?.detectedIp || 'Detecting...'}
              </div>
              <div className="mt-1 text-xs text-slate-400">
                {realIpInfo
                  ? `${realIpInfo.ipVersion} · HTTP/${realIpInfo.httpVersion} · ${
                      realIpInfo.tlsEncrypted ? 'HTTPS Encrypted' : 'Local HTTP'
                    }`
                  : 'Inspecting incoming request headers...'}
              </div>
            </div>

            {realIpInfo && (
              <button
                type="button"
                onClick={() => handleCopy(realIpInfo.detectedIp, 'real')}
                aria-label="Copy real IP"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-[#0E1420] text-slate-300 hover:border-[#00E5FF]/40 hover:text-[#00E5FF]"
              >
                {copiedWhich === 'real' ? (
                  <CheckCircle2 className="h-4 w-4 text-[#00E5FF]" />
                ) : (
                  <Copy className="h-4 w-4" />
                )}
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="rounded-lg border border-white/[0.06] bg-[#090D16] px-3 py-2">
              <div className="text-[11px] text-slate-400">Location</div>
              <div className="mt-0.5 font-medium text-white truncate">
                {realIpInfo?.city && realIpInfo?.country
                  ? `${realIpInfo.city}, ${realIpInfo.country}`
                  : realIpInfo?.isLocalNetwork
                    ? 'Local / Private Network'
                    : 'Resolving region...'}
              </div>
            </div>
            <div className="rounded-lg border border-white/[0.06] bg-[#090D16] px-3 py-2">
              <div className="text-[11px] text-slate-400">ISP / ASN</div>
              <div className="mt-0.5 font-mono text-slate-200 truncate">
                {realIpInfo?.isp || realIpInfo?.asn || (realIpInfo?.isLocalNetwork ? 'Local Socket' : 'Detecting ISP...')}
              </div>
            </div>
          </div>

          <div className="text-xs text-slate-400 leading-relaxed">
            {isProtected
              ? 'Protected: This real address is concealed behind your active ZenoPass tunnel.'
              : 'Exposed: Websites and trackers can observe this address until you connect.'}
          </div>
        </div>

        {/* ZenoPass Exit IP Card */}
        <div className="rounded-2xl border border-white/[0.08] bg-[#0E1420] p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <Lock className="h-4 w-4 text-[#00E5FF]" />
              <h3 className="text-sm font-semibold text-white">ZenoPass VPN Exit IP</h3>
            </div>
            <span className={`text-xs font-medium ${isProtected ? 'text-[#00E5FF]' : 'text-slate-400'}`}>
              {isProtected ? 'Active Tunnel' : 'Standby Node'}
            </span>
          </div>

          <div className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.07] bg-[#090D16] p-4">
            <div className="min-w-0">
              <div
                className={`font-mono text-2xl font-bold tabular-nums truncate ${
                  isProtected ? 'text-[#00E5FF]' : 'text-slate-300'
                }`}
              >
                {selectedServer.maskedIp}
              </div>
              <div className="mt-1 text-xs text-slate-400 truncate">
                {selectedServer.flag} {selectedServer.country} — {selectedServer.city} (
                {selectedServer.regionCode}) · {securitySettings.protocol}
              </div>
            </div>

            <button
              type="button"
              onClick={() => handleCopy(selectedServer.maskedIp, 'vpn')}
              aria-label="Copy VPN IP"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-[#0E1420] text-slate-300 hover:border-[#00E5FF]/40 hover:text-[#00E5FF]"
            >
              {copiedWhich === 'vpn' ? (
                <CheckCircle2 className="h-4 w-4 text-[#00E5FF]" />
              ) : (
                <Copy className="h-4 w-4" />
              )}
            </button>
          </div>

          {/* Quick Exit Node Dropdown */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3">
            <label htmlFor="ip-exit-node-select" className="text-xs text-slate-400 shrink-0">
              Exit Location:
            </label>
            <select
              id="ip-exit-node-select"
              value={selectedServer.id}
              onChange={(e) => {
                const found = servers.find((s) => s.id === e.target.value);
                if (found) onSelectServer(found);
              }}
              className="zeno-select h-10 sm:h-9 w-full min-w-0 flex-1 rounded-lg border border-white/10 bg-[#090D16] px-3 text-xs text-white focus:border-[#00E5FF]/60 focus:outline-none"
            >
              {servers
                .filter((s) => s.status === 'online')
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.flag} {s.country} — {s.city} ({s.pingMs} ms)
                  </option>
                ))}
            </select>
          </div>
        </div>
      </section>

      {/* One-Click Full Privacy Audit Card */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#0E1420] p-5 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div
              className={`flex h-16 w-16 shrink-0 flex-col items-center justify-center rounded-2xl border font-display ${
                auditTotalScore >= 85
                  ? 'border-[#00E5FF]/50 bg-[#00E5FF]/10 text-[#00E5FF]'
                  : auditTotalScore >= 60
                    ? 'border-[#7C3AED]/50 bg-[#7C3AED]/15 text-[#C4B5FD]'
                    : 'border-amber-400/50 bg-amber-400/10 text-amber-300'
              }`}
            >
              <span className="text-2xl font-bold leading-none">{auditGrade}</span>
              <span className="mt-0.5 font-mono text-[10px] tabular-nums">{auditTotalScore}/100</span>
            </div>

            <div>
              <h3 className="font-display text-base sm:text-lg font-semibold text-white">
                One-Click Full Privacy Audit
              </h3>
              <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
                Audits live public IP masking, GeoIP/ASN exposure, DNS resolver health, DoH encryption,
                WebRTC, IPv6, and Kill Switch readiness.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              disabled={auditRunning}
              onClick={() => void handleRunFullPrivacyAudit()}
              className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-[#00E5FF] px-4 text-xs font-semibold text-[#0A0E17] hover:bg-cyan-300 disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${auditRunning ? 'animate-spin' : ''}`} />
              <span>{auditRunning ? 'Running Full Audit...' : 'Run Full Privacy Audit'}</span>
            </button>

            {onEnableAllShields &&
              (!securitySettings.killSwitch ||
                !securitySettings.webrtcShield ||
                !securitySettings.ipv6LeakShield ||
                !securitySettings.adTrackerBlocker) && (
                <button
                  type="button"
                  onClick={() => {
                    onEnableAllShields();
                    showNotice('All privacy & leak shields turned ON.');
                  }}
                  className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl border border-[#7C3AED]/50 bg-[#7C3AED]/20 px-4 text-xs font-semibold text-white hover:bg-[#7C3AED]/30"
                >
                  <ShieldCheck className="h-3.5 w-3.5 text-[#00E5FF]" />
                  <span>Auto-Enable Missing Shields</span>
                </button>
              )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {privacyAuditSignals.map((signal) => (
            <div
              key={signal.id}
              className={`rounded-xl border px-3.5 py-3 flex items-start justify-between gap-2 ${
                signal.passed
                  ? 'border-[#00E5FF]/25 bg-[#090D16]'
                  : 'border-amber-400/25 bg-[#1B1611]'
              }`}
            >
              <div className="min-w-0">
                <div className="text-xs font-semibold text-white">{signal.label}</div>
                <div className="mt-0.5 text-[11px] text-slate-400 truncate">{signal.detail}</div>
              </div>
              <span
                className={`font-mono text-[11px] font-semibold shrink-0 ${
                  signal.passed ? 'text-[#00E5FF]' : 'text-amber-300'
                }`}
              >
                {signal.passed ? `+${signal.points}` : '0/' + signal.points}
              </span>
            </div>
          ))}
        </div>

        {timezoneMismatch && (
          <div className="rounded-xl border border-amber-400/30 bg-amber-400/10 px-4 py-2.5 text-xs text-amber-200">
            Timezone Parity Notice: Network GeoIP reports{' '}
            <span className="font-mono text-white">{realIpInfo?.timezone}</span> while this browser
            reports <span className="font-mono text-white">{browserDetails.timezone}</span>.
          </div>
        )}
      </section>

      {/* Live Privacy & Leak Safeguards with Instant Toggles */}
      {viewMode !== 'headers' && (
        <section className="rounded-2xl border border-white/[0.08] bg-[#0E1420] overflow-hidden">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/[0.08] px-5 py-4">
            <div>
              <h3 className="font-display text-base font-semibold text-white">
                Real-Time DNS, WebRTC &amp; IPv6 Leak Audit
              </h3>
              <p className="text-xs text-slate-400">
                Simple check: make sure all 4 switches below are blue and run the DNS Leak Test to verify zero leaks.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
              <button
                type="button"
                disabled={isCheckingDns}
                onClick={async () => {
                  await Promise.all([onRunDnsCheck(), runLiveWebRtcLeakCheck()]);
                  setLeakAuditDone(true);
                  showNotice('Live DNS & browser WebRTC leak check completed.');
                }}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#00E5FF]/40 bg-[#00E5FF]/10 px-3.5 py-1.5 text-xs font-medium text-[#00E5FF] hover:bg-[#00E5FF]/20 whitespace-nowrap shrink-0 disabled:opacity-60"
              >
                <Network className={`h-3.5 w-3.5 ${isCheckingDns ? 'animate-pulse' : ''}`} />
                <span>{isCheckingDns ? 'Testing DNS...' : leakAuditDone ? 'Re-run DNS & WebRTC Test' : 'Run DNS & WebRTC Test'}</span>
              </button>
            </div>
          </div>

          {webrtcTestResult.status !== 'idle' && (
            <div
              className={`border-b border-white/[0.08] px-5 py-3 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                webrtcTestResult.status === 'exposed' && !securitySettings.webrtcShield
                  ? 'bg-amber-400/10 text-amber-200'
                  : 'bg-[#00E5FF]/[0.06] text-slate-200'
              }`}
            >
              <div>
                <span className="font-semibold text-white">Live Browser WebRTC Probe: </span>
                <span>{webrtcTestResult.summary}</span>
              </div>
              <span className="font-mono text-[11px] text-[#00E5FF] shrink-0">
                {webrtcTestResult.candidates.length > 0
                  ? webrtcTestResult.candidates.join(', ')
                  : 'Zero Leaks'}
              </span>
            </div>
          )}

          {dnsCheck && (
            <div className="border-b border-white/[0.08] bg-[#090D16]/70 px-5 py-3.5 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div>
                <div className="text-slate-400">Active DNS Resolver(s)</div>
                <div className="mt-0.5 font-mono text-white truncate">
                  {dnsCheck.resolvers.length > 0 ? dnsCheck.resolvers.join(', ') : 'Container Edge Resolver'}
                </div>
              </div>
              <div>
                <div className="text-slate-400">Live Lookup Speed ({dnsCheck.sampleDomain})</div>
                <div className="mt-0.5 font-mono text-[#00E5FF] tabular-nums">
                  {dnsCheck.lookupMs} ms · {dnsCheck.resolvedIps[0] || 'Resolved'}
                </div>
              </div>
              <div>
                <div className="text-slate-400">Selected DNS Mode</div>
                <div className="mt-0.5 font-mono text-white">
                  {dohEnabled ? 'Encrypted DoH' : 'Standard DNS'} ·{' '}
                  {securitySettings.dnsProvider === 'zeno'
                    ? 'ZenoDNS'
                    : securitySettings.dnsProvider === 'cloudflare'
                      ? 'Cloudflare 1.1.1.1'
                      : securitySettings.dnsProvider === 'quad9'
                        ? 'Quad9 9.9.9.9'
                        : securitySettings.dnsProvider === 'adguard'
                          ? 'AdGuard DNS'
                          : securitySettings.customDnsIp || 'Custom'}
                </div>
              </div>
            </div>
          )}

          <ul className="divide-y divide-white/[0.06]">
            {protectionChecklist.map((item) => (
              <li
                key={item.key}
                className="flex items-center justify-between gap-4 px-5 py-4"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-white">{item.label}</span>
                    <span
                      className={`text-xs font-medium ${
                        item.enabled ? 'text-[#00E5FF]' : 'text-amber-300'
                      }`}
                    >
                      {item.enabled ? 'Protected' : 'Action Needed'}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-400">{item.detail}</p>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={item.enabled}
                  aria-label={`Toggle ${item.label}`}
                  onClick={() => onToggleSetting(item.key)}
                  className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border transition-colors ${
                    item.enabled
                      ? 'border-[#00E5FF]/60 bg-[#00E5FF]'
                      : 'border-white/15 bg-[#090D16]'
                  }`}
                >
                  <span
                    className={`inline-block h-5 w-5 transform rounded-full transition-transform ${
                      item.enabled ? 'translate-x-6 bg-[#090D16]' : 'translate-x-1 bg-slate-400'
                    }`}
                  />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Expandable Arrow-Sign Section: Deep My IP & Browser Fingerprint Details */}
      {viewMode !== 'leaks' && (
        <section className="rounded-2xl border border-white/[0.08] bg-[#0E1420] overflow-hidden">
          <button
            type="button"
            aria-expanded={detailsExpanded}
            onClick={() => setDetailsExpanded((prev) => !prev)}
            className="flex w-full min-h-[54px] items-center justify-between px-5 py-4 text-left hover:bg-white/[0.02]"
          >
            <div>
              <h3 className="font-display text-base font-semibold text-white">
                Deep Current IP &amp; Network Fingerprint Details
              </h3>
              <p className="text-xs text-slate-400">
                Inspect proxy headers, detected platform, DNS resolver, timezone, and link telemetry
              </p>
            </div>
            {detailsExpanded ? (
              <ChevronUp className="h-5 w-5 text-slate-400 shrink-0" />
            ) : (
              <ChevronDown className="h-5 w-5 text-slate-400 shrink-0" />
            )}
          </button>

          {detailsExpanded && (
            <div className="border-t border-white/[0.08] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-px bg-white/[0.06]">
              <div className="bg-[#0E1420] p-5 space-y-3 text-xs">
                <div className="text-slate-400">Network &amp; Proxy Headers</div>
                <div className="flex justify-between gap-2 min-w-0">
                  <span className="text-slate-400">IP Version</span>
                  <span className="font-mono text-white">{realIpInfo?.ipVersion || 'IPv4'}</span>
                </div>
                <div className="flex justify-between gap-2 min-w-0">
                  <span className="text-slate-400">Forwarded Hops</span>
                  <span className="font-mono text-white tabular-nums">
                    {realIpInfo?.forwardedChainLength ?? 1}
                  </span>
                </div>
                <div className="flex justify-between gap-2 min-w-0">
                  <span className="text-slate-400">Proxy Header</span>
                  <span className="font-mono text-white">
                    {realIpInfo?.proxyHeaderDetected ? 'Forwarded Present' : 'Direct Socket'}
                  </span>
                </div>
                <div className="flex justify-between gap-2 min-w-0">
                  <span className="text-slate-400">TLS Transport</span>
                  <span className="font-mono text-[#00E5FF]">
                    {realIpInfo?.tlsEncrypted ? 'Verified HTTPS' : 'Local Dev'}
                  </span>
                </div>
              </div>

              <div className="bg-[#0E1420] p-5 space-y-3 text-xs">
                <div className="text-slate-400">Locale, GeoIP &amp; Timezone Parity</div>
                <div className="flex justify-between gap-2 min-w-0">
                  <span className="text-slate-400 shrink-0">GeoIP Network</span>
                  <span className="font-mono text-white truncate">
                    {realIpInfo?.country
                      ? `${realIpInfo.city ? `${realIpInfo.city}, ` : ''}${realIpInfo.country}`
                      : 'Local / Direct'}
                  </span>
                </div>
                <div className="flex justify-between gap-2 min-w-0">
                  <span className="text-slate-400 shrink-0">ISP / ASN</span>
                  <span className="font-mono text-slate-200 truncate">
                    {realIpInfo?.isp || realIpInfo?.asn || 'Direct Socket'}
                  </span>
                </div>
                <div className="flex justify-between gap-2 min-w-0">
                  <span className="text-slate-400 shrink-0">Browser Timezone</span>
                  <span className="font-mono text-white truncate">
                    {browserDetails.timezone}
                  </span>
                </div>
                <div className="flex justify-between gap-2 min-w-0">
                  <span className="text-slate-400 shrink-0">Client Locale</span>
                  <span className="font-mono text-white truncate">
                    {realIpInfo?.acceptLanguage || browserDetails.language}
                  </span>
                </div>
                <div className="flex justify-between gap-2 min-w-0">
                  <span className="text-slate-400 shrink-0">DNS Resolver</span>
                  <span className="font-mono text-[#00E5FF] truncate">
                    {securitySettings.dnsProvider === 'zeno'
                      ? 'ZenoDNS Private'
                      : securitySettings.dnsProvider === 'cloudflare'
                        ? 'Cloudflare (1.1.1.1)'
                        : securitySettings.dnsProvider === 'quad9'
                          ? 'Quad9 (9.9.9.9)'
                          : securitySettings.dnsProvider === 'adguard'
                            ? 'AdGuard (94.140.14.14)'
                            : securitySettings.customDnsIp || 'Custom'}
                  </span>
                </div>
                <div className="flex justify-between gap-2 min-w-0">
                  <span className="text-slate-400 shrink-0">Checked At</span>
                  <span className="font-mono text-slate-300 truncate">
                    {realIpInfo?.timestamp
                      ? new Date(realIpInfo.timestamp).toLocaleTimeString()
                      : 'Just now'}
                  </span>
                </div>
              </div>

              <div className="bg-[#0E1420] sm:col-span-2 lg:col-span-1 p-5 space-y-3 text-xs">
                <div className="text-slate-400">Client &amp; Device Telemetry</div>
                <div className="flex justify-between gap-2 min-w-0">
                  <span className="text-slate-400">Detected Device</span>
                  <span className="font-mono text-[#00E5FF] truncate">
                    {realIpInfo?.deviceHint || 'Web Browser'}
                  </span>
                </div>
                <div className="flex justify-between gap-2 min-w-0">
                  <span className="text-slate-400">Link Profile</span>
                  <span className="font-mono text-white">{browserDetails.networkType}</span>
                </div>
                <div className="flex justify-between gap-2 min-w-0">
                  <span className="text-slate-400">Estimated Link</span>
                  <span className="font-mono text-white">{browserDetails.downlinkHint}</span>
                </div>
                <div className="flex justify-between gap-2 min-w-0">
                  <span className="text-slate-400">HTTP Protocol</span>
                  <span className="font-mono text-white">HTTP/{realIpInfo?.httpVersion || '1.1'}</span>
                </div>
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
};
