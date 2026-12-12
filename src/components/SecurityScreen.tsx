import React, { useState } from 'react';
import {
  Activity,
  ChevronDown,
  ChevronUp,
  FileText,
  Globe,
  Laptop,
  Layers,
  Lock,
  Network,
  Plus,
  Radio,
  RefreshCw,
  RotateCcw,
  Shield,
  ShieldCheck,
  Sliders,
  Split,
  Wifi,
  X,
} from 'lucide-react';
import { DEFAULT_SECURITY_SETTINGS, LANGUAGE_OPTIONS } from '../data/mockVpnData';
import {
  DnsCheckResult,
  DnsProvider,
  LegalDocType,
  SecuritySettings,
  SplitTunnelMode,
  SupportedLanguage,
  VpnProtocol,
  VpnServer,
  VpnTransportMode,
} from '../types/vpn';
import { ActionMenu } from './ActionMenu';

interface SecurityScreenProps {
  settings: SecuritySettings;
  servers: VpnServer[];
  mtuSize: number;
  keepaliveSeconds: number;
  lanBypass: boolean;
  dohEnabled: boolean;
  vpnTransportMode: VpnTransportMode;
  dnsCheck: DnsCheckResult | null;
  isCheckingDns: boolean;
  onChangeMtuSize: (val: number) => void;
  onChangeKeepaliveSeconds: (val: number) => void;
  onToggleLanBypass: () => void;
  onToggleDoh: () => void;
  onChangeVpnTransportMode: (mode: VpnTransportMode) => void;
  onRunDnsCheck: (domain?: string) => Promise<void>;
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
  onUpdateAdvanced: (updates: Partial<SecuritySettings>) => void;
  onOpenLegal: (doc: LegalDocType) => void;
}

interface SwitchRowProps {
  id: string;
  icon: React.ReactNode;
  title: string;
  simpleHint: string;
  description: string;
  enabled: boolean;
  onToggle: () => void;
}

const SwitchRow: React.FC<SwitchRowProps> = ({
  id,
  icon,
  title,
  simpleHint,
  description,
  enabled,
  onToggle,
}) => {
  return (
    <div className="flex items-center justify-between gap-4 px-5 py-4 sm:px-6">
      <div className="flex items-start gap-3.5 min-w-0">
        <div
          className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${
            enabled
              ? 'border-[#00E5FF]/35 bg-[#00E5FF]/10 text-[#00E5FF]'
              : 'border-white/10 bg-[#090D16] text-slate-400'
          }`}
        >
          {icon}
        </div>
        <div className="min-w-0">
          <label htmlFor={id} className="block text-sm font-medium text-white cursor-pointer">
            {title}
          </label>
          <div className="mt-0.5 text-xs font-medium text-[#00E5FF]/90">{simpleHint}</div>
          <p className="mt-0.5 text-xs text-slate-400 leading-relaxed">{description}</p>
        </div>
      </div>

      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={enabled}
        onClick={onToggle}
        className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00E5FF] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0E1420] ${
          enabled ? 'border-[#00E5FF]/60 bg-[#00E5FF]' : 'border-white/15 bg-[#090D16]'
        }`}
      >
        <span
          className={`inline-block h-5 w-5 transform rounded-full transition-transform duration-200 ${
            enabled ? 'translate-x-6 bg-[#090D16]' : 'translate-x-1 bg-slate-400'
          }`}
        />
      </button>
    </div>
  );
};

const DNS_PRESET_DETAILS: Record<
  DnsProvider,
  { name: string; address: string; plainSummary: string }
> = {
  zeno: {
    name: 'ZenoPass Private DNS',
    address: '10.64.0.1 (DoH)',
    plainSummary: 'Best default: keeps zero logs and blocks ads & tracking scripts automatically.',
  },
  cloudflare: {
    name: 'Cloudflare Public DNS',
    address: '1.1.1.1 / 1.0.0.1',
    plainSummary: 'Ultra-fast website lookups worldwide with strict privacy commitment.',
  },
  quad9: {
    name: 'Quad9 Security DNS',
    address: '9.9.9.9',
    plainSummary: 'Automatically blocks known scam, phishing, and malware websites before they load.',
  },
  adguard: {
    name: 'AdGuard Clean DNS',
    address: '94.140.14.14',
    plainSummary: 'Stops annoying banner ads, pop-up trackers, and suspicious domains across apps.',
  },
  custom: {
    name: 'Custom DNS Server',
    address: 'User Defined',
    plainSummary: 'Enter your own trusted IPv4 DNS server address below.',
  },
};

export const SecurityScreen: React.FC<SecurityScreenProps> = ({
  settings,
  servers,
  mtuSize,
  keepaliveSeconds,
  lanBypass,
  dohEnabled,
  vpnTransportMode,
  dnsCheck,
  isCheckingDns,
  onChangeMtuSize,
  onChangeKeepaliveSeconds,
  onToggleLanBypass,
  onToggleDoh,
  onChangeVpnTransportMode,
  onRunDnsCheck,
  onToggleSetting,
  onSelectProtocol,
  onUpdateAdvanced,
  onOpenLegal,
}) => {
  const [newDomain, setNewDomain] = useState('');
  const [newTrustedWifi, setNewTrustedWifi] = useState('');
  const [dnsTestDomain, setDnsTestDomain] = useState('example.com');
  const [tuningOpen, setTuningOpen] = useState(true);
  const trustedNetworks = settings.trustedNetworks || [];

  const protocols: Array<{
    id: VpnProtocol;
    subtitle: string;
    detail: string;
    bestFor: string;
  }> = [
    {
      id: 'WireGuard',
      subtitle: 'Fastest & Battery Friendly · Default',
      bestFor: 'Best for everyday browsing, HD/4K streaming, and mobile phones.',
      detail:
        'Modern lightweight tunnel with instant connect times and high speeds using ChaCha20 encryption.',
    },
    {
      id: 'OpenVPN',
      subtitle: 'Maximum Compatibility',
      bestFor: 'Best for routers, older devices, and strict hotel or office Wi-Fi.',
      detail:
        'Reliable AES-256-GCM transport that works smoothly over TCP port 443 when UDP is blocked.',
    },
    {
      id: 'ZenoStealth',
      subtitle: 'Disguised Traffic · Anti-Censorship',
      bestFor: 'Best when a network tries to block VPN connections.',
      detail:
        'Hides VPN packets inside normal HTTPS web traffic so deep packet filters cannot tell you are using a VPN.',
    },
  ];

  const multiHopNodes = servers.filter((s) => s.multiHopSupported);
  const activeDnsMeta = DNS_PRESET_DETAILS[settings.dnsProvider] || DNS_PRESET_DETAILS.zeno;

  const handleAddDomain = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newDomain.trim().toLowerCase().slice(0, 120);
    if (!cleaned) return;
    if (settings.splitTunnelDomains.includes(cleaned) || settings.splitTunnelDomains.length >= 15) {
      return;
    }
    onUpdateAdvanced({
      splitTunnelDomains: [...settings.splitTunnelDomains, cleaned],
    });
    setNewDomain('');
  };

  const handleRemoveDomain = (domain: string) => {
    onUpdateAdvanced({
      splitTunnelDomains: settings.splitTunnelDomains.filter((d) => d !== domain),
    });
  };

  const handleAddTrustedWifi = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newTrustedWifi.trim().slice(0, 48);
    if (!clean || trustedNetworks.length >= 10) return;
    if (!trustedNetworks.includes(clean)) {
      onUpdateAdvanced({ trustedNetworks: [...trustedNetworks, clean] });
    }
    setNewTrustedWifi('');
  };

  const handleRemoveTrustedWifi = (ssid: string) => {
    onUpdateAdvanced({
      trustedNetworks: trustedNetworks.filter((item) => item !== ssid),
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-white">
            DNS Shield, VPN Security &amp; Settings
          </h2>
          <p className="mt-0.5 text-sm text-slate-400">
            Simple privacy controls explained in plain language — pick a DNS resolver, protect your
            Wi-Fi, and test for DNS leaks anytime.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => {
              onUpdateAdvanced({
                killSwitch: true,
                autoConnectUntrustedWifi: true,
                adTrackerBlocker: true,
                webrtcShield: true,
                ipv6LeakShield: true,
                protocol: 'WireGuard',
                dnsProvider: 'zeno',
              });
              onChangeMtuSize(1420);
            }}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#00E5FF] px-4 text-xs font-semibold text-[#0A0E17] hover:bg-cyan-300"
          >
            <ShieldCheck className="h-4 w-4" />
            <span>1-Click Recommended Setup</span>
          </button>

          <ActionMenu
            ariaLabel="Security presets menu"
            items={[
              {
                id: 'max-privacy',
                label: 'Apply Max Privacy Preset',
                icon: <ShieldCheck className="h-3.5 w-3.5" />,
                onSelect: () => {
                  onUpdateAdvanced({
                    killSwitch: true,
                    adTrackerBlocker: true,
                    webrtcShield: true,
                    ipv6LeakShield: true,
                    multiHopEnabled: true,
                    protocol: 'ZenoStealth',
                  });
                },
              },
              {
                id: 'gaming-preset',
                label: 'Apply Low-Latency Preset',
                icon: <Sliders className="h-3.5 w-3.5" />,
                onSelect: () => {
                  onUpdateAdvanced({
                    multiHopEnabled: false,
                    protocol: 'WireGuard',
                  });
                  onChangeMtuSize(1420);
                },
              },
              {
                id: 'reset-defaults',
                label: 'Reset Recommended Defaults',
                icon: <RotateCcw className="h-3.5 w-3.5" />,
                onSelect: () => {
                  onUpdateAdvanced(DEFAULT_SECURITY_SETTINGS);
                  onChangeMtuSize(1420);
                  onChangeKeepaliveSeconds(25);
                },
              },
              {
                id: 'privacy-doc',
                label: 'Read Privacy Policy',
                icon: <FileText className="h-3.5 w-3.5" />,
                onSelect: () => onOpenLegal('privacy'),
              },
            ]}
          />
        </div>
      </div>

      {/* Encrypted DNS Protection, Resolver Presets & Live DNS Leak Test */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#0E1420] p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#00E5FF]/35 bg-[#00E5FF]/10 text-[#00E5FF]">
              <Network className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-display text-base sm:text-lg font-semibold text-white">
                Encrypted DNS Shield &amp; Live DNS Check
              </h3>
              <p className="text-xs text-slate-400 leading-relaxed">
                DNS translates website names (like google.com) into IP addresses. Keeping DNS
                encrypted stops your ISP from logging which websites you visit.
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={isCheckingDns}
            onClick={() => void onRunDnsCheck(dnsTestDomain)}
            className="inline-flex min-h-[42px] shrink-0 items-center justify-center gap-2 rounded-xl border border-[#00E5FF]/40 bg-[#00E5FF]/10 px-4 text-xs font-semibold text-[#00E5FF] hover:bg-[#00E5FF]/20 disabled:opacity-60"
          >
            {isCheckingDns ? (
              <RefreshCw className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Activity className="h-3.5 w-3.5" />
            )}
            <span>{isCheckingDns ? 'Checking DNS...' : 'Test My DNS Now'}</span>
          </button>
        </div>

        {/* 1-Tap Plain-English DNS Protection Goals */}
        <div className="space-y-2">
          <div className="text-xs font-medium text-slate-300">
            1-Tap DNS Protection Goals (Easiest Pick)
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {(
              [
                {
                  id: 'zeno' as DnsProvider,
                  title: 'Balanced Privacy',
                  desc: 'Private DNS + zero logs + blocks trackers',
                  enableBlocker: true,
                },
                {
                  id: 'adguard' as DnsProvider,
                  title: 'Block Ads & Pop-Ups',
                  desc: 'Cleaner pages & fewer app ads everywhere',
                  enableBlocker: true,
                },
                {
                  id: 'quad9' as DnsProvider,
                  title: 'Block Scams & Malware',
                  desc: 'Stops phishing & harmful sites early',
                  enableBlocker: true,
                },
                {
                  id: 'cloudflare' as DnsProvider,
                  title: 'Fastest Lookup',
                  desc: '1.1.1.1 low-latency browsing & gaming',
                  enableBlocker: false,
                },
              ] as const
            ).map((goal) => {
              const active = settings.dnsProvider === goal.id;
              return (
                <button
                  key={goal.id}
                  type="button"
                  onClick={() => {
                    onUpdateAdvanced({
                      dnsProvider: goal.id,
                      ...(goal.enableBlocker ? { adTrackerBlocker: true } : {}),
                    });
                    if (!dohEnabled) onToggleDoh();
                  }}
                  className={`rounded-xl border p-3 text-left transition-colors ${
                    active
                      ? 'border-[#00E5FF]/55 bg-[#00E5FF]/[0.08]'
                      : 'border-white/[0.08] bg-[#090D16] hover:border-white/20'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs font-semibold text-white">
                    <span>{goal.title}</span>
                    {active && <span className="text-[11px] text-[#00E5FF]">Active</span>}
                  </div>
                  <p className="mt-1 text-[11px] text-slate-400 leading-relaxed">{goal.desc}</p>
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <div>
            <label htmlFor="dns-provider" className="block text-xs font-medium text-slate-300 mb-1.5">
              Choose DNS Resolver
            </label>
            <select
              id="dns-provider"
              value={settings.dnsProvider}
              onChange={(e) => onUpdateAdvanced({ dnsProvider: e.target.value as DnsProvider })}
              className="zeno-select h-11 w-full rounded-xl border border-white/10 bg-[#090D16] px-3 text-xs text-white focus:border-[#00E5FF]/60 focus:outline-none"
            >
              <option value="zeno">ZenoPass Private DNS (Ad-Block + Zero Logs)</option>
              <option value="cloudflare">Cloudflare (1.1.1.1 · Fastest)</option>
              <option value="quad9">Quad9 (9.9.9.9 · Malware Shield)</option>
              <option value="adguard">AdGuard DNS (94.140.14.14 · Ad Filter)</option>
              <option value="custom">Custom DNS IP Address</option>
            </select>
          </div>

          <div>
            <label htmlFor="ui-language" className="block text-xs font-medium text-slate-300 mb-1.5">
              Website &amp; App Language
            </label>
            <select
              id="ui-language"
              value={settings.language}
              onChange={(e) =>
                onUpdateAdvanced({ language: e.target.value as SupportedLanguage })
              }
              className="zeno-select h-11 w-full rounded-xl border border-white/10 bg-[#090D16] px-3 text-xs text-white focus:border-[#00E5FF]/60 focus:outline-none"
            >
              {LANGUAGE_OPTIONS.map((lang) => (
                <option key={lang.code} value={lang.code}>
                  {lang.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.08] bg-[#090D16] px-4 py-2.5">
            <div>
              <div className="text-xs font-medium text-white">DNS-over-HTTPS (DoH)</div>
              <div className="text-[11px] text-slate-400">Encrypts DNS requests</div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={dohEnabled}
              aria-label="Toggle DNS over HTTPS"
              onClick={onToggleDoh}
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors ${
                dohEnabled ? 'border-[#00E5FF]/60 bg-[#00E5FF]' : 'border-white/15 bg-[#0E1420]'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full transition-transform ${
                  dohEnabled ? 'translate-x-6 bg-[#090D16]' : 'translate-x-1 bg-slate-400'
                }`}
              />
            </button>
          </div>
        </div>

        <div className="rounded-xl border border-white/[0.07] bg-[#090D16] px-4 py-3 text-xs space-y-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-medium text-white">{activeDnsMeta.name}</span>
            <span className="font-mono text-[#00E5FF]">{activeDnsMeta.address}</span>
          </div>
          <p className="text-slate-400">{activeDnsMeta.plainSummary}</p>
        </div>

        {settings.dnsProvider === 'custom' && (
          <div>
            <label htmlFor="custom-dns-ip" className="block text-xs font-medium text-slate-400 mb-1.5">
              Custom IPv4 DNS Address
            </label>
            <input
              id="custom-dns-ip"
              type="text"
              value={settings.customDnsIp}
              onChange={(e) => onUpdateAdvanced({ customDnsIp: e.target.value })}
              placeholder="Enter custom IPv4 DNS (e.g., 1.1.1.1 or 8.8.8.8)"
              maxLength={45}
              className="h-10 w-full rounded-xl border border-white/10 bg-[#090D16] px-3 text-xs font-mono text-white placeholder:text-slate-500"
            />
          </div>
        )}

        {/* Quick Custom Domain DNS Test */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void onRunDnsCheck(dnsTestDomain);
          }}
          className="flex flex-col sm:flex-row sm:items-center gap-2 rounded-xl border border-white/[0.07] bg-[#090D16] p-3"
        >
          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            <span className="text-[11px] text-slate-400 mr-1">Quick test site:</span>
            {['example.com', 'google.com', 'cloudflare.com', 'wikipedia.org'].map((site) => (
              <button
                key={site}
                type="button"
                onClick={() => {
                  setDnsTestDomain(site);
                  void onRunDnsCheck(site);
                }}
                className={`rounded-lg border px-2.5 py-1 text-[11px] font-mono transition-colors ${
                  dnsTestDomain === site
                    ? 'border-[#00E5FF]/50 bg-[#00E5FF]/10 text-[#00E5FF]'
                    : 'border-white/10 bg-[#0E1420] text-slate-300 hover:text-white'
                }`}
              >
                {site}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2 flex-1 min-w-0">
            <input
              type="text"
              value={dnsTestDomain}
              onChange={(e) => setDnsTestDomain(e.target.value)}
              placeholder="Or type any domain (e.g., bbc.com)"
              maxLength={100}
              className="h-9 flex-1 min-w-0 rounded-lg border border-white/10 bg-[#0E1420] px-3 text-xs font-mono text-white placeholder:text-slate-500 focus:border-[#00E5FF]/60 focus:outline-none"
            />
            <button
              type="submit"
              disabled={isCheckingDns}
              className="h-9 rounded-lg border border-[#00E5FF]/40 bg-[#00E5FF]/10 px-3 text-xs font-semibold text-[#00E5FF] hover:bg-[#00E5FF]/20 disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              Verify
            </button>
          </div>
        </form>

        {dnsCheck && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-px rounded-xl border border-white/[0.08] bg-white/[0.06] overflow-hidden text-xs">
            <div className="bg-[#090D16] p-3.5">
              <div className="text-slate-400">Active System Resolvers</div>
              <div className="mt-1 font-mono text-white truncate">
                {dnsCheck.resolvers.length > 0 ? dnsCheck.resolvers.join(', ') : 'Default Edge DNS'}
              </div>
            </div>
            <div className="bg-[#090D16] p-3.5">
              <div className="text-slate-400">Live Lookup Speed ({dnsCheck.sampleDomain})</div>
              <div className="mt-1 font-mono font-semibold text-[#00E5FF] tabular-nums">
                {dnsCheck.lookupMs} ms · {dnsCheck.resolvedIps[0] || 'Verified'}
              </div>
            </div>
            <div className="bg-[#090D16] p-3.5">
              <div className="text-slate-400">DNS Transport Status</div>
              <div className="mt-1 font-mono text-white">
                {dohEnabled ? 'DoH Protected' : 'Standard UDP'} · IPv6{' '}
                {dnsCheck.ipv6Reachable ? 'Resolved' : 'Shielded'}
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Core Protection & Leak Prevention Toggles */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#0E1420] divide-y divide-white/[0.07]">
        <SwitchRow
          id="toggle-kill-switch"
          icon={<Shield className="h-5 w-5" />}
          title="Kill Switch"
          simpleHint="In simple words: pauses internet if VPN disconnects"
          description="Immediately stops all internet traffic if the VPN drops, so your real IP address is never exposed by accident."
          enabled={settings.killSwitch}
          onToggle={() => onToggleSetting('killSwitch')}
        />

        <SwitchRow
          id="toggle-untrusted-wifi"
          icon={<Wifi className="h-5 w-5" />}
          title="Auto-Connect on Public Wi-Fi"
          simpleHint="In simple words: protects you automatically in cafes, hotels & airports"
          description="Turns ZenoPass on automatically whenever your phone or laptop joins an unfamiliar Wi-Fi network."
          enabled={settings.autoConnectUntrustedWifi}
          onToggle={() => onToggleSetting('autoConnectUntrustedWifi')}
        />

        <SwitchRow
          id="toggle-ad-blocker"
          icon={<Radio className="h-5 w-5" />}
          title="Ad, Tracker & Malware Blocker"
          simpleHint="In simple words: blocks annoying ads and spy trackers"
          description="Filters advertising scripts, cross-site trackers, and dangerous phishing links right at the DNS layer."
          enabled={settings.adTrackerBlocker}
          onToggle={() => onToggleSetting('adTrackerBlocker')}
        />

        <SwitchRow
          id="toggle-webrtc-shield"
          icon={<Globe className="h-5 w-5" />}
          title="WebRTC Leak Shield"
          simpleHint="In simple words: stops video calls/browsers revealing your real IP"
          description="Blocks browsers from leaking local or real ISP IP addresses during peer-to-peer WebRTC media checks."
          enabled={settings.webrtcShield}
          onToggle={() => onToggleSetting('webrtcShield')}
        />

        <SwitchRow
          id="toggle-ipv6-shield"
          icon={<Lock className="h-5 w-5" />}
          title="IPv6 Leak Prevention"
          simpleHint="In simple words: blocks hidden secondary IPv6 traffic outside VPN"
          description="Drops unencrypted IPv6 packets outside the tunnel so dual-stack Wi-Fi or mobile carriers never bypass protection."
          enabled={settings.ipv6LeakShield}
          onToggle={() => onToggleSetting('ipv6LeakShield')}
        />

        <SwitchRow
          id="toggle-lan-bypass"
          icon={<Laptop className="h-5 w-5" />}
          title="Allow Local Home Wi-Fi Devices (LAN Access)"
          simpleHint="In simple words: lets Wi-Fi printers, Chromecast & Smart TVs work normally"
          description="Keeps access open to local 192.168.x.x devices like printers, NAS drives, and Smart TVs while internet traffic stays encrypted."
          enabled={lanBypass}
          onToggle={onToggleLanBypass}
        />

        {/* Trusted Wi-Fi Networks Exception List */}
        <div className="px-5 py-4 sm:px-6 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <div className="text-sm font-medium text-white">Trusted Wi-Fi Networks (Auto-Connect Bypass)</div>
              <p className="text-xs text-slate-400">
                Add your home or office Wi-Fi names (max 10) so ZenoPass knows which networks you trust.
              </p>
            </div>
            <span className="font-mono text-xs text-slate-400 tabular-nums">
              {trustedNetworks.length}/10 saved
            </span>
          </div>

          <form onSubmit={handleAddTrustedWifi} className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              maxLength={48}
              value={newTrustedWifi}
              onChange={(e) => setNewTrustedWifi(e.target.value)}
              placeholder="e.g., Home-Fiber-5G or Office_Private"
              className="h-10 flex-1 min-w-0 rounded-xl border border-white/10 bg-[#090D16] px-3 text-xs text-white placeholder:text-slate-500 focus:border-[#00E5FF]/60 focus:outline-none"
            />
            <button
              type="submit"
              disabled={trustedNetworks.length >= 10}
              className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-[#090D16] px-3.5 text-xs font-medium text-slate-200 hover:border-[#00E5FF]/40 hover:text-[#00E5FF] disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Trust Wi-Fi</span>
            </button>
          </form>

          {trustedNetworks.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {trustedNetworks.map((ssid) => (
                <span
                  key={ssid}
                  className="inline-flex items-center gap-2 rounded-lg border border-white/10 bg-[#090D16] px-3 py-1.5 text-xs font-mono text-slate-200"
                >
                  <Wifi className="h-3 w-3 text-[#00E5FF]" />
                  <span>{ssid}</span>
                  <button
                    type="button"
                    onClick={() => handleRemoveTrustedWifi(ssid)}
                    aria-label={`Remove trusted Wi-Fi ${ssid}`}
                    className="text-slate-400 hover:text-rose-400"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Protocol Selection */}
      <section className="space-y-3">
        <div>
          <h3 className="font-display text-base font-semibold text-white">VPN Tunnel Protocol</h3>
          <p className="text-xs sm:text-sm text-slate-400">
            Not sure which to choose? Keep WireGuard selected — it is the fastest and safest for most users.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {protocols.map((protocol) => {
            const isActive = settings.protocol === protocol.id;
            return (
              <button
                key={protocol.id}
                type="button"
                onClick={() => onSelectProtocol(protocol.id)}
                aria-pressed={isActive}
                className={`flex flex-col justify-between rounded-2xl border p-5 text-left transition-colors ${
                  isActive
                    ? 'border-[#00E5FF]/60 bg-[#00E5FF]/[0.07]'
                    : 'border-white/[0.08] bg-[#0E1420] hover:border-white/20'
                }`}
              >
                <div className="space-y-2 w-full">
                  <div className="flex items-start justify-between gap-2 w-full">
                    <div>
                      <div className="font-display text-base font-semibold text-white">
                        {protocol.id}
                      </div>
                      <div className="text-xs text-[#00E5FF] mt-0.5">{protocol.subtitle}</div>
                    </div>
                    <span
                      className={`text-xs font-medium whitespace-nowrap shrink-0 ${
                        isActive ? 'text-[#00E5FF]' : 'text-slate-500'
                      }`}
                    >
                      {isActive ? 'Active' : 'Select'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-200 leading-relaxed">{protocol.bestFor}</p>
                </div>

                <p className="mt-3 text-xs text-slate-400 leading-relaxed">{protocol.detail}</p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Expandable Arrow-Sign Section: Connection Port, Packet MTU & Keepalive Sliders */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#0E1420] overflow-hidden">
        <button
          type="button"
          aria-expanded={tuningOpen}
          onClick={() => setTuningOpen((prev) => !prev)}
          className="flex w-full min-h-[54px] items-center justify-between px-5 py-4 text-left hover:bg-white/[0.02]"
        >
          <div className="flex items-center gap-3">
            <Sliders className="h-5 w-5 text-[#00E5FF]" />
            <div>
              <h3 className="font-display text-base font-semibold text-white">
                Connection Port &amp; Speed Fine-Tuning Sliders
              </h3>
              <p className="text-xs text-slate-400">
                Switch port for restricted Wi-Fi, or adjust MTU &amp; mobile keepalive sliders
              </p>
            </div>
          </div>
          {tuningOpen ? (
            <ChevronUp className="h-5 w-5 text-slate-400 shrink-0" />
          ) : (
            <ChevronDown className="h-5 w-5 text-slate-400 shrink-0" />
          )}
        </button>

        {tuningOpen && (
          <div className="border-t border-white/[0.08] p-5 sm:p-6 space-y-6">
            <div>
              <label htmlFor="vpn-port-mode" className="block text-xs font-medium text-slate-200 mb-1.5">
                Connection Port / Transport Mode
              </label>
              <select
                id="vpn-port-mode"
                value={vpnTransportMode}
                onChange={(e) => onChangeVpnTransportMode(e.target.value as VpnTransportMode)}
                className="zeno-select h-10 w-full sm:max-w-md rounded-xl border border-white/10 bg-[#090D16] px-3 text-xs text-white"
              >
                <option value="auto">Auto Port (Recommended — Picks fastest route)</option>
                <option value="udp-51820">UDP Port 51820 (Best speed for gaming &amp; 4K video)</option>
                <option value="tcp-443">TCP Port 443 (Looks like HTTPS — Bypasses strict firewalls)</option>
              </select>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <div className="flex items-center justify-between text-xs mb-2">
                  <label htmlFor="mtu-slider" className="font-medium text-slate-200">
                    Tunnel MTU Packet Size
                  </label>
                  <span className="font-mono text-[#00E5FF] tabular-nums">{mtuSize} bytes</span>
                </div>
                <input
                  id="mtu-slider"
                  type="range"
                  min={1280}
                  max={1500}
                  step={10}
                  value={mtuSize}
                  onChange={(e) => onChangeMtuSize(Number(e.target.value))}
                  className="zeno-slider w-full"
                />
                <p className="mt-2 text-xs text-slate-400">
                  Leave at 1420 for home Wi-Fi. Lower to 1280–1360 if mobile 4G/5G pages stall.
                </p>
              </div>

              <div>
                <div className="flex items-center justify-between text-xs mb-2">
                  <label htmlFor="keepalive-slider" className="font-medium text-slate-200">
                    Mobile Keepalive Heartbeat
                  </label>
                  <span className="font-mono text-[#00E5FF] tabular-nums">{keepaliveSeconds}s</span>
                </div>
                <input
                  id="keepalive-slider"
                  type="range"
                  min={10}
                  max={60}
                  step={5}
                  value={keepaliveSeconds}
                  onChange={(e) => onChangeKeepaliveSeconds(Number(e.target.value))}
                  className="zeno-slider w-full"
                />
                <p className="mt-2 text-xs text-slate-400">
                  Keeps your VPN awake when switching smoothly between home Wi-Fi and cellular data.
                </p>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Multi-Hop & Split Tunneling */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-2xl border border-white/[0.08] bg-[#0E1420] p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <Layers className="h-5 w-5 text-[#00E5FF]" />
              <div>
                <h3 className="font-display text-base font-semibold text-white">
                  Multi-Hop (Double VPN)
                </h3>
                <p className="text-xs text-slate-400">
                  In simple words: sends traffic through 2 countries instead of 1 for extra privacy
                </p>
              </div>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={settings.multiHopEnabled}
              aria-label="Toggle Multi-Hop"
              onClick={() => onToggleSetting('multiHopEnabled')}
              className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border transition-colors ${
                settings.multiHopEnabled
                  ? 'border-[#00E5FF]/60 bg-[#00E5FF]'
                  : 'border-white/15 bg-[#090D16]'
              }`}
            >
              <span
                className={`inline-block h-5 w-5 transform rounded-full transition-transform ${
                  settings.multiHopEnabled ? 'translate-x-6 bg-[#090D16]' : 'translate-x-1 bg-slate-400'
                }`}
              />
            </button>
          </div>

          <div>
            <label htmlFor="multihop-entry" className="block text-xs font-medium text-slate-400 mb-1.5">
              First Stop (Entry Country)
            </label>
            <select
              id="multihop-entry"
              disabled={!settings.multiHopEnabled}
              value={settings.multiHopEntryId}
              onChange={(e) => onUpdateAdvanced({ multiHopEntryId: e.target.value })}
              className="zeno-select h-10 w-full rounded-xl border border-white/10 bg-[#090D16] px-3 text-xs text-white disabled:opacity-50"
            >
              {multiHopNodes.map((node) => (
                <option key={node.id} value={node.id}>
                  {node.flag} {node.country} — {node.city} ({node.regionCode})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="rounded-2xl border border-white/[0.08] bg-[#0E1420] p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <Split className="h-5 w-5 text-[#00E5FF]" />
              <div>
                <h3 className="font-display text-base font-semibold text-white">Split Tunneling</h3>
                <p className="text-xs text-slate-400">
                  In simple words: let local bank sites skip the VPN while everything else stays inside
                </p>
              </div>
            </div>

            <div className="inline-flex flex-wrap rounded-xl border border-white/10 bg-[#090D16] p-1 self-start sm:self-auto">
              {(
                [
                  { id: 'off', label: 'Off' },
                  { id: 'bypass', label: 'Skip Listed' },
                  { id: 'only', label: 'VPN Only' },
                ] as Array<{ id: SplitTunnelMode; label: string }>
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onUpdateAdvanced({ splitTunnelMode: opt.id })}
                  className={`min-h-[34px] rounded-lg px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    settings.splitTunnelMode === opt.id
                      ? 'bg-[#7C3AED] text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <form onSubmit={handleAddDomain} className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={newDomain}
              onChange={(e) => setNewDomain(e.target.value)}
              placeholder="e.g., mybank.com or 192.168.1.0/24"
              className="h-10 flex-1 min-w-0 rounded-xl border border-white/10 bg-[#090D16] px-3 text-xs text-white placeholder:text-slate-500 focus:border-[#00E5FF]/60 focus:outline-none"
            />
            <button
              type="submit"
              className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-[#090D16] px-3.5 text-xs font-medium text-slate-200 hover:border-[#00E5FF]/40 hover:text-[#00E5FF] whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add</span>
            </button>
          </form>

          {settings.splitTunnelDomains.length > 0 && (
            <ul className="divide-y divide-white/[0.06] rounded-xl border border-white/[0.07] bg-[#090D16]">
              {settings.splitTunnelDomains.map((domain) => (
                <li
                  key={domain}
                  className="flex items-center justify-between px-3.5 py-2 text-xs font-mono text-slate-300"
                >
                  <span className="truncate">{domain}</span>
                  <button
                    type="button"
                    onClick={() => handleRemoveDomain(domain)}
                    aria-label={`Remove ${domain}`}
                    className="text-slate-500 hover:text-rose-400 p-1"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      {/* No-Logs Policy Summary Card + Legal Links */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#0E1420] p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-start gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[#7C3AED]/40 bg-[#7C3AED]/15 text-[#A78BFA]">
            <ShieldCheck className="h-6 w-6" />
          </div>

          <div className="space-y-2 flex-1">
            <h3 className="font-display text-lg font-semibold text-white">
              Verified No-Logs Policy
            </h3>
            <p className="text-sm text-slate-300 leading-relaxed">
              ZenoPass never records your browsing history, DNS lookups, real IP address, or
              session times. Servers run in memory-only (RAM) mode so nothing can be written to disk.
            </p>
            <div className="pt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-400">
              <span>RAM-Only Diskless Nodes</span>
              <span aria-hidden="true">·</span>
              <span>Zero DNS Retention</span>
              <span aria-hidden="true">·</span>
              <span>Independent Audits</span>
              <span aria-hidden="true">·</span>
              <span className="text-[#00E5FF]">99.98% 30-Day Mesh Uptime</span>
            </div>

            <div className="mt-3 rounded-xl border border-[#00E5FF]/20 bg-[#090D16] px-4 py-3 text-xs text-slate-300 leading-relaxed">
              <div className="flex flex-wrap items-center justify-between gap-2 font-semibold text-white">
                <span>Warrant Canary &amp; Transparency Report</span>
                <span className="font-mono text-[11px] text-[#00E5FF]">Verified Active</span>
              </div>
              <p className="mt-1 text-slate-400">
                As of today, ZenoPass has received zero gag orders, zero secret data subpoenas, and zero
                government backdoor requests across all operational jurisdictions.
              </p>
            </div>
          </div>
        </div>

        <div className="pt-4 border-t border-white/[0.07] flex flex-wrap items-center gap-3 sm:gap-4">
          <button
            type="button"
            onClick={() => onOpenLegal('privacy')}
            className="inline-flex min-h-[44px] sm:min-h-[40px] items-center gap-2 rounded-lg border border-white/10 bg-[#090D16] px-4 py-2 text-xs font-medium text-slate-200 hover:border-[#00E5FF]/40 hover:text-[#00E5FF] transition-colors"
          >
            <FileText className="h-3.5 w-3.5" />
            <span>Privacy Policy</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenLegal('terms')}
            className="inline-flex min-h-[44px] sm:min-h-[40px] items-center gap-2 rounded-lg border border-white/10 bg-[#090D16] px-4 py-2 text-xs font-medium text-slate-200 hover:border-[#00E5FF]/40 hover:text-[#00E5FF] transition-colors"
          >
            <FileText className="h-3.5 w-3.5" />
            <span>Terms of Service</span>
          </button>
        </div>
      </section>
    </div>
  );
};
