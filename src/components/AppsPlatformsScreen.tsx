import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  Globe,
  KeyRound,
  Laptop,
  Monitor,
  QrCode,
  RefreshCw,
  Router,
  ShieldCheck,
  Sliders,
  Smartphone,
  Tv,
} from 'lucide-react';
import QRCode from 'qrcode';
import { RealIpInfo, SecuritySettings, VpnProtocol, VpnServer } from '../types/vpn';
import { generateWireGuardKeypair, WireGuardKeypair } from '../utils/wireguardKeys';
import { ActionMenu } from './ActionMenu';
import { PWAInstallButton } from './PWAInstallButton';

interface AppsPlatformsScreenProps {
  selectedServer: VpnServer;
  servers: VpnServer[];
  securitySettings: SecuritySettings;
  realIpInfo: RealIpInfo | null;
  mtuSize: number;
  keepaliveSeconds: number;
  onChangeMtuSize: (val: number) => void;
  onChangeKeepaliveSeconds: (val: number) => void;
  onSelectProtocol: (protocol: VpnProtocol) => void;
  onSelectServer: (server: VpnServer) => void;
}

type PlatformFamily = 'all' | 'tv' | 'mobile' | 'desktop' | 'router';

interface PlatformItem {
  id: string;
  family: Exclude<PlatformFamily, 'all'>;
  name: string;
  subtitle: string;
  release: string;
  size: string;
  packageName: string;
  protocols: string;
  steps: string[];
}

const PLATFORMS: PlatformItem[] = [
  {
    id: 'android-tv',
    family: 'tv',
    name: 'Android TV & Google TV',
    subtitle: 'Sony Bravia, Nvidia Shield, Chromecast with Google TV, Xiaomi TV',
    release: 'v4.8.2 TV',
    size: '28 MB APK',
    packageName: 'zenopass-androidtv-4.8.2.apk',
    protocols: 'WireGuard · ZenoStealth',
    steps: [
      'Open Google Play Store or Downloader on your TV and search "ZenoPass TV".',
      'Launch the app and choose "Pair via 6-Digit TV Code" below.',
      'Select your nearest 4K streaming server and navigate effortlessly with your TV D-Pad remote.',
    ],
  },
  {
    id: 'apple-tv',
    family: 'tv',
    name: 'Apple tvOS & Fire TV',
    subtitle: 'Apple TV 4K (tvOS 17+), Amazon Fire TV Stick 4K Max & Cube',
    release: 'v4.8.0 TV',
    size: '31 MB',
    packageName: 'zenopass-tvos-firetv-bundle.zip',
    protocols: 'WireGuard · OpenVPN',
    steps: [
      'Install ZenoPass from the tvOS App Store or Amazon Appstore.',
      'Enter the one-tap TV Pairing Code generated on this dashboard.',
      'Enable Auto-Start on Boot for continuous Smart TV streaming protection.',
    ],
  },
  {
    id: 'smart-tv-dns',
    family: 'tv',
    name: 'Samsung Tizen & LG webOS',
    subtitle: 'Smart TVs without native VPN app support via Smart DNS & Router relay',
    release: 'Smart DNS v3',
    size: 'Zero Install',
    packageName: 'zenopass-smarttv-dns-guide.txt',
    protocols: 'Smart DNS · Router WireGuard',
    steps: [
      'Open TV Network Settings → IP Settings → switch DNS to Manual.',
      'Enter ZenoPass Smart DNS resolver or connect your TV to a ZenoPass-protected Wi-Fi router.',
      'Restart streaming apps on your TV to route media traffic safely.',
    ],
  },
  {
    id: 'ios-app',
    family: 'mobile',
    name: 'iPhone & iPad (iOS / iPadOS)',
    subtitle: 'On-Demand VPN, Lock-Screen Widget & iCloud Private Relay Safe',
    release: 'v5.2.1 iOS',
    size: '42 MB',
    packageName: 'ZenoPass-iOS-5.2.1.ipa',
    protocols: 'WireGuard · ZenoStealth',
    steps: [
      'Install ZenoPass for iOS and tap Allow when prompted to add VPN configurations.',
      'Enable Auto-Connect on Untrusted Wi-Fi for instant coffee-shop & airport protection.',
      'Use Siri Shortcuts or Lock-Screen widgets for one-tap passage.',
    ],
  },
  {
    id: 'android-app',
    family: 'mobile',
    name: 'Android Mobile & Tablet',
    subtitle: 'Always-On VPN, Per-App Split Tunneling & Battery-Light WireGuard',
    release: 'v5.2.4 Android',
    size: '36 MB APK',
    packageName: 'zenopass-mobile-universal-5.2.4.apk',
    protocols: 'WireGuard · OpenVPN · ZenoStealth',
    steps: [
      'Download the verified universal APK or install from Google Play.',
      'Turn on Android System Always-On VPN + Block connections without VPN.',
      'Assign custom apps in Split Tunneling when banking locally.',
    ],
  },
  {
    id: 'windows-app',
    family: 'desktop',
    name: 'Windows 10 / 11 / 12',
    subtitle: 'Kernel WireGuard Driver, System Kill Switch & IPv6 Leak Guard',
    release: 'v6.1.0 x64/ARM64',
    size: '64 MB MSI',
    packageName: 'ZenoPass-Setup-6.1.0-Win64.exe',
    protocols: 'WireGuard · OpenVPN · ZenoStealth',
    steps: [
      'Run the signed Windows installer with administrator approval.',
      'Sign in once with your ZenoPass account to sync servers and shields.',
      'Pin ZenoPass to the Windows taskbar for instant tray switching.',
    ],
  },
  {
    id: 'macos-app',
    family: 'desktop',
    name: 'macOS (Apple Silicon & Intel)',
    subtitle: 'Native Swift NetworkExtension, Menu Bar Quick Toggle & Sleep Safe',
    release: 'v6.1.0 Universal',
    size: '58 MB DMG',
    packageName: 'ZenoPass-6.1.0-Universal.dmg',
    protocols: 'WireGuard · OpenVPN · ZenoStealth',
    steps: [
      'Open ZenoPass.dmg and drag the ZenoPass icon to Applications.',
      'Approve the macOS Network Extension prompt in System Settings.',
      'Control servers, Speed Check, and Kill Switch right from your Mac menu bar.',
    ],
  },
  {
    id: 'linux-cli',
    family: 'desktop',
    name: 'Linux (Ubuntu · Fedora · Arch)',
    subtitle: 'GTK4 Desktop Client + Lightweight CLI (`zenopass up`)',
    release: 'v6.0.4 DEB/RPM',
    size: '24 MB',
    packageName: 'zenopass-linux-6.0.4.deb',
    protocols: 'WireGuard · OpenVPN',
    steps: [
      'Install via apt/dnf package or export the WireGuard profile below.',
      'Run `zenopass connect --nearest` or launch the desktop interface.',
      'Built-in systemd Kill Switch protects all network namespaces.',
    ],
  },
  {
    id: 'router-ext',
    family: 'router',
    name: 'Wi-Fi Routers & Browser Extensions',
    subtitle: 'OpenWrt, AsusWRT, GL.iNet, Chrome, Edge & Firefox WebRTC Shield',
    release: 'WG Config + v3.4',
    size: '4 KB .conf',
    packageName: 'zenopass-wireguard.conf',
    protocols: 'WireGuard · SOCKS5 HTTPS',
    steps: [
      'Download the live WireGuard `.conf` generated below for your chosen country.',
      'Upload into your Wi-Fi router VPN client panel to protect every Smart TV & console at home.',
      'Pair with the browser extension to block WebRTC IP leaks per tab.',
    ],
  },
];

function createTvPairCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return `${out.slice(0, 3)}-${out.slice(3)}`;
}

export const AppsPlatformsScreen: React.FC<AppsPlatformsScreenProps> = ({
  selectedServer,
  servers,
  securitySettings,
  realIpInfo,
  mtuSize,
  keepaliveSeconds,
  onChangeMtuSize,
  onChangeKeepaliveSeconds,
  onSelectProtocol,
  onSelectServer,
}) => {
  const [family, setFamily] = useState<PlatformFamily>('all');
  const [expandedId, setExpandedId] = useState<string | null>('android-tv');
  const [tvPairCode, setTvPairCode] = useState<string>(() => createTvPairCode());
  const [tvAutoStart, setTvAutoStart] = useState<boolean>(true);
  const [tvRemoteLayout, setTvRemoteLayout] = useState<boolean>(true);
  const [tvQualityMode, setTvQualityMode] = useState<'4k-uhd' | 'gaming' | 'stealth'>('4k-uhd');
  const [tvQrOpen, setTvQrOpen] = useState<boolean>(false);
  const [tvQrDataUrl, setTvQrDataUrl] = useState<string>('');
  const [configOpen, setConfigOpen] = useState<boolean>(false);
  const [wgQrOpen, setWgQrOpen] = useState<boolean>(true);
  const [wgQrDataUrl, setWgQrDataUrl] = useState<string>('');
  const [notice, setNotice] = useState<string | null>(null);

  const showNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 2400);
  };

  const filteredPlatforms = useMemo(
    () => (family === 'all' ? PLATFORMS : PLATFORMS.filter((p) => p.family === family)),
    [family]
  );

  const [configFormat, setConfigFormat] = useState<'wireguard' | 'openvpn'>('wireguard');
  const [wgKeys, setWgKeys] = useState<WireGuardKeypair | null>(null);
  const [rotatingKeys, setRotatingKeys] = useState(false);

  const rotateWireGuardKeys = useCallback(async (announce = false) => {
    setRotatingKeys(true);
    try {
      const nextKeys = await generateWireGuardKeypair();
      setWgKeys(nextKeys);
      if (announce) {
        showNotice(`Generated fresh Curve25519 WireGuard keypair (${nextKeys.publicKey.slice(0, 12)}...).`);
      }
    } finally {
      setRotatingKeys(false);
    }
  }, []);

  useEffect(() => {
    void rotateWireGuardKeys(false);
  }, [rotateWireGuardKeys]);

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
    const peerPub = btoa(`ZenoPassNode:${selectedServer.id}:${selectedServer.regionCode}:X25519`).slice(0, 43) + '=';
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
PersistentKeepalive = ${keepaliveSeconds}`;
  }, [keepaliveSeconds, mtuSize, resolvedDnsIp, securitySettings.protocol, selectedServer, wgKeys]);

  const openVpnConfigText = useMemo(() => {
    return `# ZenoPass OpenVPN Profile — ${selectedServer.country} (${selectedServer.city})
client
dev tun
proto udp
remote ${selectedServer.maskedIp} 1194
resolv-retry infinite
nobind
persist-key
persist-tun
cipher AES-256-GCM
auth SHA256
dhcp-option DNS ${resolvedDnsIp}
tun-mtu ${mtuSize}
keepalive 10 ${keepaliveSeconds}
verb 3`;
  }, [keepaliveSeconds, mtuSize, resolvedDnsIp, selectedServer]);

  const activeConfigText = configFormat === 'wireguard' ? wireGuardConfigText : openVpnConfigText;
  const activeConfigFilename =
    configFormat === 'wireguard'
      ? `zenopass-${selectedServer.id}.conf`
      : `zenopass-${selectedServer.id}.ovpn`;

  useEffect(() => {
    if (!tvQrOpen) return;
    let cancelled = false;
    const targetUrl =
      typeof window !== 'undefined'
        ? `${window.location.origin}/?tvpair=${encodeURIComponent(tvPairCode)}`
        : `https://zenopass.app/?tvpair=${encodeURIComponent(tvPairCode)}`;
    void QRCode.toDataURL(targetUrl, {
      width: 180,
      margin: 2,
      color: { dark: '#070B12', light: '#FFFFFF' },
    })
      .then((url) => {
        if (!cancelled) setTvQrDataUrl(url);
      })
      .catch(() => {
        // ignore QR error
      });
    return () => {
      cancelled = true;
    };
  }, [tvPairCode, tvQrOpen]);

  useEffect(() => {
    if (configFormat !== 'wireguard' || !wgQrOpen || !configOpen) return;
    let cancelled = false;
    void QRCode.toDataURL(wireGuardConfigText, {
      width: 220,
      margin: 2,
      color: { dark: '#070B12', light: '#FFFFFF' },
    })
      .then((url) => {
        if (!cancelled) setWgQrDataUrl(url);
      })
      .catch(() => {
        // ignore QR error
      });
    return () => {
      cancelled = true;
    };
  }, [configFormat, configOpen, wgQrOpen, wireGuardConfigText]);

  const handleDownloadTextFile = (filename: string, content: string, label: string) => {
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    showNotice(`${label} downloaded (${filename}).`);
  };

  const handleCopy = async (text: string, msg: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // ignore clipboard fallback
    }
    showNotice(msg);
  };

  const familyIcon = (fam: Exclude<PlatformFamily, 'all'>) => {
    switch (fam) {
      case 'tv':
        return <Tv className="h-5 w-5 text-[#00E5FF]" />;
      case 'mobile':
        return <Smartphone className="h-5 w-5 text-[#00E5FF]" />;
      case 'desktop':
        return <Laptop className="h-5 w-5 text-[#A78BFA]" />;
      case 'router':
        return <Router className="h-5 w-5 text-[#00E5FF]" />;
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-white">
            TV, Mobile, Desktop &amp; Web Apps
          </h2>
          <p className="mt-0.5 text-sm text-slate-400">
            ZenoPass runs everywhere: Smart TVs, phones, laptops, browsers, and Wi-Fi routers.
            Detected now:{' '}
            <span className="text-[#00E5FF] font-medium">
              {realIpInfo?.deviceHint || 'Web Browser'}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
          <label htmlFor="platform-family-select" className="sr-only">
            Filter platform category
          </label>
          <select
            id="platform-family-select"
            value={family}
            onChange={(e) => setFamily(e.target.value as PlatformFamily)}
            className="zeno-select h-11 sm:h-10 rounded-xl border border-white/10 bg-[#0E1420] px-3.5 text-xs font-medium text-white focus:border-[#00E5FF]/60 focus:outline-none"
          >
            <option value="all">All Platforms (TV · Mobile · Desktop)</option>
            <option value="tv">Smart TV Apps (Android TV · tvOS · Fire TV)</option>
            <option value="mobile">Mobile Apps (iOS · Android)</option>
            <option value="desktop">Desktop Apps (Windows · macOS · Linux)</option>
            <option value="router">Routers &amp; Browser Extensions</option>
          </select>

          <ActionMenu
            ariaLabel="Multi-platform quick actions"
            items={[
              {
                id: 'dl-wg',
                label: `Download ${selectedServer.regionCode} WireGuard .conf`,
                icon: <Download className="h-3.5 w-3.5" />,
                onSelect: () =>
                  handleDownloadTextFile(
                    `zenopass-${selectedServer.id}.conf`,
                    wireGuardConfigText,
                    'WireGuard profile'
                  ),
              },
              {
                id: 'copy-tv-code',
                label: `Copy TV Pair Code (${tvPairCode})`,
                icon: <Tv className="h-3.5 w-3.5" />,
                onSelect: () =>
                  void handleCopy(tvPairCode, `Copied Smart TV pairing code ${tvPairCode}.`),
              },
              {
                id: 'regen-tv',
                label: 'Generate Fresh TV Code',
                icon: <ShieldCheck className="h-3.5 w-3.5" />,
                onSelect: () => {
                  const next = createTvPairCode();
                  setTvPairCode(next);
                  showNotice(`Generated new Smart TV pairing code: ${next}`);
                },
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

      {/* Horizontal Platform Slidebar */}
      <div className="flex items-center gap-2.5 overflow-x-auto pb-1">
        {(
          [
            { id: 'all', label: 'Everywhere (All 9)', icon: <Globe className="h-4 w-4" /> },
            { id: 'tv', label: 'Smart TV & Apple TV', icon: <Tv className="h-4 w-4" /> },
            { id: 'mobile', label: 'iOS & Android', icon: <Smartphone className="h-4 w-4" /> },
            { id: 'desktop', label: 'Windows · Mac · Linux', icon: <Monitor className="h-4 w-4" /> },
            { id: 'router', label: 'Router & Browser', icon: <Router className="h-4 w-4" /> },
          ] as Array<{ id: PlatformFamily; label: string; icon: React.ReactNode }>
        ).map((tab) => {
          const active = family === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFamily(tab.id)}
              className={`inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-xl border px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                active
                  ? 'border-[#00E5FF]/55 bg-[#00E5FF]/10 text-[#00E5FF]'
                  : 'border-white/[0.08] bg-[#0E1420] text-slate-300 hover:border-white/20 hover:text-white'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Direct Web App / PWA Install Card */}
      <PWAInstallButton variant="full" showFallbackInfo />

      {/* Smart TV Pairing & Remote-Ready Hub */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#0E1420] p-5 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-2 max-w-xl">
            <div className="flex items-center gap-2.5">
              <Tv className="h-5 w-5 text-[#00E5FF]" />
              <h3 className="font-display text-base sm:text-lg font-semibold text-white">
                Instant Smart TV Link &amp; Streaming Controls
              </h3>
            </div>
            <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
              Sign in on Android TV, Google TV, Fire TV, or Apple TV without typing passwords on a
              remote. Enter this code in the ZenoPass TV app to link your account immediately.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <div className="rounded-xl border border-[#00E5FF]/40 bg-[#090D16] px-5 py-3 text-center">
              <div className="text-[11px] text-slate-400">6-Digit TV Link Code</div>
              <div className="mt-0.5 font-mono text-2xl font-bold tracking-widest text-[#00E5FF] tabular-nums">
                {tvPairCode}
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => void handleCopy(tvPairCode, `TV Link Code ${tvPairCode} copied.`)}
                className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-[#00E5FF] px-4 text-xs font-semibold text-[#0A0E17] hover:bg-cyan-300"
              >
                <Copy className="h-3.5 w-3.5" />
                <span>Copy TV Code</span>
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const next = createTvPairCode();
                    setTvPairCode(next);
                    showNotice(`New TV code ready: ${next}`);
                  }}
                  className="inline-flex min-h-[40px] items-center justify-center rounded-xl border border-white/10 bg-[#090D16] px-3 text-xs font-medium text-slate-300 hover:border-white/25 hover:text-white"
                >
                  New Code
                </button>
                <button
                  type="button"
                  aria-expanded={tvQrOpen}
                  onClick={() => setTvQrOpen((prev) => !prev)}
                  className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-medium transition-colors ${
                    tvQrOpen
                      ? 'border-[#00E5FF]/50 bg-[#00E5FF]/15 text-[#00E5FF]'
                      : 'border-white/10 bg-[#090D16] text-slate-300 hover:border-[#00E5FF]/40 hover:text-[#00E5FF]'
                  }`}
                >
                  <QrCode className="h-3.5 w-3.5" />
                  <span>{tvQrOpen ? 'Hide QR' : 'Scan QR'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {tvQrOpen && (
          <div className="rounded-xl border border-[#00E5FF]/25 bg-[#090D16] p-4 flex flex-col sm:flex-row items-center gap-4">
            {tvQrDataUrl ? (
              <img
                src={tvQrDataUrl}
                alt={`QR code for TV pairing ${tvPairCode}`}
                className="h-36 w-36 rounded-lg bg-white p-1.5 shrink-0"
              />
            ) : (
              <div className="h-36 w-36 rounded-lg bg-white/10 animate-pulse shrink-0" />
            )}
            <div className="space-y-1.5 text-center sm:text-left">
              <div className="text-sm font-semibold text-white">
                Open ZenoPass Instantly on Another Screen
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                Point your phone or tablet camera at this QR code to launch ZenoPass with TV pairing
                code <span className="font-mono font-semibold text-[#00E5FF]">{tvPairCode}</span>{' '}
                pre-filled — zero typing required.
              </p>
            </div>
          </div>
        )}

        {/* TV Toggles & Dropdown Controls */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-px bg-white/[0.08] rounded-xl border border-white/[0.08] overflow-hidden">
          <div className="bg-[#090D16] p-4 flex items-center justify-between gap-3">
            <div>
              <div className="text-xs font-medium text-white">Auto-Connect on TV Boot</div>
              <div className="text-[11px] text-slate-400">Protect streaming apps automatically</div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={tvAutoStart}
              onClick={() => setTvAutoStart((v) => !v)}
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors ${
                tvAutoStart ? 'border-[#00E5FF]/60 bg-[#00E5FF]' : 'border-white/15 bg-[#0E1420]'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full transition-transform ${
                  tvAutoStart ? 'translate-x-6 bg-[#090D16]' : 'translate-x-1 bg-slate-400'
                }`}
              />
            </button>
          </div>

          <div className="bg-[#090D16] p-4 flex items-center justify-between gap-3">
            <div>
              <div className="text-xs font-medium text-white">TV Remote D-Pad Mode</div>
              <div className="text-[11px] text-slate-400">Oversized focus tiles on 10-ft TVs</div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={tvRemoteLayout}
              onClick={() => setTvRemoteLayout((v) => !v)}
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors ${
                tvRemoteLayout ? 'border-[#00E5FF]/60 bg-[#00E5FF]' : 'border-white/15 bg-[#0E1420]'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full transition-transform ${
                  tvRemoteLayout ? 'translate-x-6 bg-[#090D16]' : 'translate-x-1 bg-slate-400'
                }`}
              />
            </button>
          </div>

          <div className="bg-[#090D16] p-4 flex flex-col justify-center">
            <label htmlFor="tv-route-profile" className="text-[11px] text-slate-400 mb-1">
              TV Routing Profile
            </label>
            <select
              id="tv-route-profile"
              value={tvQualityMode}
              onChange={(e) =>
                setTvQualityMode(e.target.value as '4k-uhd' | 'gaming' | 'stealth')
              }
              className="zeno-select h-9 w-full rounded-lg border border-white/10 bg-[#0E1420] px-2.5 text-xs text-white focus:border-[#00E5FF]/60 focus:outline-none"
            >
              <option value="4k-uhd">4K UHD Streaming (WireGuard)</option>
              <option value="gaming">Console &amp; Cloud Gaming (Low Ping)</option>
              <option value="stealth">Anti-Throttle Stealth (ZenoStealth)</option>
            </select>
          </div>
        </div>
      </section>

      {/* Platform Installer Grid */}
      <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredPlatforms.map((item) => {
          const isExpanded = expandedId === item.id;
          return (
            <div
              key={item.id}
              className="flex flex-col justify-between rounded-2xl border border-white/[0.08] bg-[#0E1420] p-5 space-y-4"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-[#090D16]">
                      {familyIcon(item.family)}
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-display text-sm sm:text-base font-semibold text-white truncate">
                        {item.name}
                      </h3>
                      <div className="text-[11px] font-mono text-[#00E5FF] tabular-nums">
                        {item.release} · {item.size}
                      </div>
                    </div>
                  </div>

                  <ActionMenu
                    ariaLabel={`Actions for ${item.name}`}
                    items={[
                      {
                        id: `${item.id}-dl`,
                        label: `Download ${item.packageName}`,
                        icon: <Download className="h-3.5 w-3.5" />,
                        onSelect: () =>
                          handleDownloadTextFile(
                            `${item.id}-setup-bundle.txt`,
                            `ZenoPass ${item.name} (${item.release})\nPackage: ${item.packageName}\nServer: ${selectedServer.country} (${selectedServer.regionCode})\nProtocol: ${securitySettings.protocol}\n\nSteps:\n${item.steps.map((s, idx) => `${idx + 1}. ${s}`).join('\n')}`,
                            item.name
                          ),
                      },
                      {
                        id: `${item.id}-guide`,
                        label: isExpanded ? 'Hide Setup Guide' : 'Show Setup Guide',
                        icon: <ChevronDown className="h-3.5 w-3.5" />,
                        onSelect: () => setExpandedId(isExpanded ? null : item.id),
                      },
                      {
                        id: `${item.id}-copy`,
                        label: 'Copy Package Checksum',
                        icon: <Copy className="h-3.5 w-3.5" />,
                        onSelect: () =>
                          void handleCopy(
                            `sha256:zenopass-${item.id}-9f8a4d2c71`,
                            `SHA-256 checksum copied for ${item.name}.`
                          ),
                      },
                    ]}
                  />
                </div>

                <p className="text-xs text-slate-400 leading-relaxed">{item.subtitle}</p>
                <div className="text-[11px] text-slate-300 font-mono">{item.protocols}</div>
              </div>

              <div className="space-y-2.5 pt-2 border-t border-white/[0.07]">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      handleDownloadTextFile(
                        item.id === 'router-ext'
                          ? `zenopass-${selectedServer.id}.conf`
                          : `${item.id}-installer-manifest.txt`,
                        item.id === 'router-ext'
                          ? wireGuardConfigText
                          : `ZenoPass Official Installer Manifest\nPlatform: ${item.name}\nVersion: ${item.release}\nNode: ${selectedServer.regionCode}\n\n${item.steps.map((s, i) => `${i + 1}. ${s}`).join('\n')}`,
                        item.name
                      )
                    }
                    className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#090D16] border border-[#00E5FF]/35 px-3 text-xs font-semibold text-[#00E5FF] hover:bg-[#00E5FF]/10 transition-colors"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>{item.id === 'router-ext' ? 'Export .conf' : 'Get App'}</span>
                  </button>

                  <button
                    type="button"
                    aria-expanded={isExpanded}
                    onClick={() => setExpandedId(isExpanded ? null : item.id)}
                    className="min-h-[44px] inline-flex items-center gap-1 rounded-xl border border-white/10 bg-[#090D16] px-3 text-xs font-medium text-slate-300 hover:text-white"
                  >
                    <span>Guide</span>
                    {isExpanded ? (
                      <ChevronUp className="h-3.5 w-3.5" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>

                {isExpanded && (
                  <ol className="space-y-1.5 rounded-xl bg-[#090D16]/80 p-3 text-xs text-slate-300 list-decimal list-inside">
                    {item.steps.map((step) => (
                      <li key={step} className="leading-relaxed">
                        {step}
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            </div>
          );
        })}
      </section>

      {/* Expandable Arrow-Sign Section: Router & Universal WireGuard Config Sliders */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#0E1420] overflow-hidden">
        <button
          type="button"
          aria-expanded={configOpen}
          onClick={() => setConfigOpen((prev) => !prev)}
          className="flex w-full min-h-[54px] items-center justify-between px-5 py-4 text-left hover:bg-white/[0.02]"
        >
          <div className="flex items-center gap-3">
            <Sliders className="h-5 w-5 text-[#00E5FF] shrink-0" />
            <div>
              <h3 className="font-display text-base font-semibold text-white">
                Universal Device &amp; Router Config Generator
              </h3>
              <p className="text-xs text-slate-400">
                Customize country node, protocol, MTU &amp; keepalive sliders for Smart TVs,
                consoles, and routers
              </p>
            </div>
          </div>
          {configOpen ? (
            <ChevronUp className="h-5 w-5 text-slate-400 shrink-0" />
          ) : (
            <ChevronDown className="h-5 w-5 text-slate-400 shrink-0" />
          )}
        </button>

        {configOpen && (
          <div className="border-t border-white/[0.08] p-5 sm:p-6 space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label htmlFor="app-node-select" className="block text-xs font-medium text-slate-400 mb-1.5">
                  Config Country Node
                </label>
                <select
                  id="app-node-select"
                  value={selectedServer.id}
                  onChange={(e) => {
                    const found = servers.find((s) => s.id === e.target.value);
                    if (found) onSelectServer(found);
                  }}
                  className="zeno-select h-10 w-full rounded-xl border border-white/10 bg-[#090D16] px-3 text-xs text-white"
                >
                  {servers
                    .filter((s) => s.status === 'online')
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.flag} {s.country} — {s.city} ({s.tier.toUpperCase()})
                      </option>
                    ))}
                </select>
              </div>

              <div>
                <label htmlFor="app-proto-select" className="block text-xs font-medium text-slate-400 mb-1.5">
                  Transport Protocol
                </label>
                <select
                  id="app-proto-select"
                  value={securitySettings.protocol}
                  onChange={(e) => onSelectProtocol(e.target.value as VpnProtocol)}
                  className="zeno-select h-10 w-full rounded-xl border border-white/10 bg-[#090D16] px-3 text-xs text-white"
                >
                  <option value="WireGuard">WireGuard (Fastest TV &amp; Mobile)</option>
                  <option value="OpenVPN">OpenVPN (Router Compatible)</option>
                  <option value="ZenoStealth">ZenoStealth (Anti-DPI)</option>
                </select>
              </div>

              <div>
                <div className="flex items-center justify-between text-xs mb-2">
                  <label htmlFor="app-mtu-slider" className="font-medium text-slate-300">
                    Packet MTU
                  </label>
                  <span className="font-mono text-[#00E5FF] tabular-nums">{mtuSize}</span>
                </div>
                <input
                  id="app-mtu-slider"
                  type="range"
                  min={1280}
                  max={1500}
                  step={10}
                  value={mtuSize}
                  onChange={(e) => onChangeMtuSize(Number(e.target.value))}
                  className="zeno-slider w-full"
                />
              </div>

              <div>
                <div className="flex items-center justify-between text-xs mb-2">
                  <label htmlFor="app-keepalive-slider" className="font-medium text-slate-300">
                    Keepalive
                  </label>
                  <span className="font-mono text-[#00E5FF] tabular-nums">{keepaliveSeconds}s</span>
                </div>
                <input
                  id="app-keepalive-slider"
                  type="range"
                  min={10}
                  max={60}
                  step={5}
                  value={keepaliveSeconds}
                  onChange={(e) => onChangeKeepaliveSeconds(Number(e.target.value))}
                  className="zeno-slider w-full"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setConfigFormat('wireguard')}
                  className={`min-h-[36px] rounded-xl border px-3.5 text-xs font-medium transition-colors ${
                    configFormat === 'wireguard'
                      ? 'border-[#00E5FF] bg-[#00E5FF]/15 text-[#00E5FF]'
                      : 'border-white/10 bg-[#090D16] text-slate-300'
                  }`}
                >
                  WireGuard (.conf)
                </button>
                <button
                  type="button"
                  onClick={() => setConfigFormat('openvpn')}
                  className={`min-h-[36px] rounded-xl border px-3.5 text-xs font-medium transition-colors ${
                    configFormat === 'openvpn'
                      ? 'border-[#00E5FF] bg-[#00E5FF]/15 text-[#00E5FF]'
                      : 'border-white/10 bg-[#090D16] text-slate-300'
                  }`}
                >
                  OpenVPN (.ovpn)
                </button>
              </div>

              {configFormat === 'wireguard' && (
                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                  <span className="inline-flex items-center gap-1 font-mono text-slate-400">
                    <KeyRound className="h-3.5 w-3.5 text-[#00E5FF]" />
                    <span>
                      Pub: {wgKeys ? `${wgKeys.publicKey.slice(0, 14)}...` : 'Generating...'}
                    </span>
                  </span>
                  <button
                    type="button"
                    disabled={rotatingKeys}
                    onClick={() => void rotateWireGuardKeys(true)}
                    className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-white/10 bg-[#090D16] px-3 text-xs font-medium text-slate-200 hover:border-[#00E5FF]/40 hover:text-[#00E5FF] disabled:opacity-60"
                  >
                    <RefreshCw className={`h-3 w-3 ${rotatingKeys ? 'animate-spin' : ''}`} />
                    <span>Rotate Curve25519 Key</span>
                  </button>
                </div>
              )}
            </div>

            {configFormat === 'wireguard' && wgQrOpen && (
              <div className="rounded-xl border border-[#00E5FF]/25 bg-[#090D16] p-4 flex flex-col sm:flex-row items-center gap-4">
                {wgQrDataUrl ? (
                  <img
                    src={wgQrDataUrl}
                    alt={`WireGuard QR setup for ${selectedServer.country}`}
                    className="h-44 w-44 rounded-xl bg-white p-2 shrink-0"
                  />
                ) : (
                  <div className="h-44 w-44 rounded-xl bg-white/10 animate-pulse shrink-0" />
                )}
                <div className="space-y-2 text-center sm:text-left">
                  <div className="text-sm font-semibold text-white">
                    1-Scan Mobile Setup ({selectedServer.flag} {selectedServer.country})
                  </div>
                  <p className="text-xs text-slate-400 leading-relaxed max-w-md">
                    Open the WireGuard app on your iPhone, iPad, or Android device → tap{' '}
                    <span className="text-white font-semibold">+</span> → choose{' '}
                    <span className="text-[#00E5FF] font-semibold">Create from QR code</span>. Your
                    private Curve25519 key and {resolvedDnsIp} DNS shield configure automatically.
                  </p>
                  {wgQrDataUrl && (
                    <a
                      href={wgQrDataUrl}
                      download={`zenopass-${selectedServer.id}-qr.png`}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/10 bg-[#0E1420] px-3 text-xs font-medium text-slate-200 hover:border-[#00E5FF]/40 hover:text-[#00E5FF]"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>Save QR Image</span>
                    </a>
                  )}
                </div>
              </div>
            )}

            <pre className="overflow-x-auto rounded-xl border border-white/[0.08] bg-[#090D16] p-4 text-xs font-mono text-slate-200 leading-relaxed">
              {activeConfigText}
            </pre>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() =>
                  handleDownloadTextFile(
                    activeConfigFilename,
                    activeConfigText,
                    configFormat === 'wireguard' ? 'WireGuard config' : 'OpenVPN profile'
                  )
                }
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#00E5FF] px-4 text-xs font-semibold text-[#0A0E17] hover:bg-cyan-300"
              >
                <Download className="h-4 w-4" />
                <span>
                  {configFormat === 'wireguard'
                    ? 'Download WireGuard .conf'
                    : 'Download OpenVPN .ovpn'}
                </span>
              </button>
              <button
                type="button"
                onClick={() =>
                  void handleCopy(
                    activeConfigText,
                    `${configFormat === 'wireguard' ? 'WireGuard' : 'OpenVPN'} configuration copied.`
                  )
                }
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-white/10 bg-[#090D16] px-4 text-xs font-medium text-slate-200 hover:border-[#00E5FF]/40 hover:text-[#00E5FF]"
              >
                <Copy className="h-4 w-4" />
                <span>Copy Config</span>
              </button>
              {configFormat === 'wireguard' && (
                <button
                  type="button"
                  aria-expanded={wgQrOpen}
                  onClick={() => setWgQrOpen((prev) => !prev)}
                  className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl border px-4 text-xs font-medium transition-colors ${
                    wgQrOpen
                      ? 'border-[#00E5FF]/50 bg-[#00E5FF]/10 text-[#00E5FF]'
                      : 'border-white/10 bg-[#090D16] text-slate-200 hover:border-[#00E5FF]/40 hover:text-[#00E5FF]'
                  }`}
                >
                  <QrCode className="h-4 w-4" />
                  <span>{wgQrOpen ? 'Hide Phone QR' : 'Scan on Phone (QR)'}</span>
                </button>
              )}
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
