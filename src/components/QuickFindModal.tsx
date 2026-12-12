import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Compass,
  CreditCard,
  Fingerprint,
  Gauge,
  Gift,
  Globe,
  HelpCircle,
  Languages,
  LifeBuoy,
  Power,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Tv,
  User as UserIcon,
  X,
} from 'lucide-react';
import { LANGUAGE_OPTIONS } from '../data/mockVpnData';
import {
  AccountPlan,
  ConnectionState,
  NavTab,
  SecuritySettings,
  SupportedLanguage,
  VpnServer,
} from '../types/vpn';

interface QuickFindModalProps {
  open: boolean;
  onClose: () => void;
  servers: VpnServer[];
  currentPlan: AccountPlan;
  connectionState: ConnectionState;
  securitySettings: SecuritySettings;
  isAdmin: boolean;
  onSelectServerAndGo: (server: VpnServer) => void;
  onNavigate: (tab: NavTab) => void;
  onToggleConnection: () => void;
  onConnectFastest: () => void;
  onApplyRecommendedSafety: () => void;
  onChangeLanguage: (lang: SupportedLanguage) => void;
  onOpenHelp: () => void;
}

interface QuickItem {
  id: string;
  group: 'Quick Actions' | 'Pages & Tools' | 'Countries' | 'Languages';
  title: string;
  subtitle: string;
  keywords: string;
  icon: React.ReactNode;
  badge?: string;
  onRun: () => void;
}

export const QuickFindModal: React.FC<QuickFindModalProps> = ({
  open,
  onClose,
  servers,
  currentPlan,
  connectionState,
  securitySettings,
  isAdmin,
  onSelectServerAndGo,
  onNavigate,
  onToggleConnection,
  onConnectFastest,
  onApplyRecommendedSafety,
  onChangeLanguage,
  onOpenHelp,
}) => {
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      const timer = setTimeout(() => inputRef.current?.focus(), 40);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const items = useMemo<QuickItem[]>(() => {
    const list: QuickItem[] = [
      {
        id: 'act-power',
        group: 'Quick Actions',
        title: connectionState === 'protected' ? 'Disconnect VPN Tunnel' : 'Connect & Protect Now',
        subtitle:
          connectionState === 'protected'
            ? 'Turn off VPN protection'
            : 'Hide your real IP address in one tap',
        keywords: 'connect disconnect protect hide ip start vpn tunnel power',
        icon: <Power className="h-4 w-4 text-[#00E5FF]" />,
        onRun: () => {
          onToggleConnection();
          onClose();
        },
      },
      {
        id: 'act-fastest',
        group: 'Quick Actions',
        title: 'Connect to Fastest Nearby Country',
        subtitle: 'Automatically picks the lowest-ping server for you',
        keywords: 'fastest auto nearest best speed low ping quick connect',
        icon: <Compass className="h-4 w-4 text-[#00E5FF]" />,
        onRun: () => {
          onConnectFastest();
          onClose();
        },
      },
      {
        id: 'act-safe',
        group: 'Quick Actions',
        title: 'Turn On Recommended Safety Shields',
        subtitle: 'Enables Kill Switch, DNS Ad Blocker, WebRTC & IPv6 guards',
        keywords: 'safe shields kill switch ad block privacy easy setup protect',
        icon: <ShieldCheck className="h-4 w-4 text-[#00E5FF]" />,
        onRun: () => {
          onApplyRecommendedSafety();
          onClose();
        },
      },
      {
        id: 'act-help',
        group: 'Quick Actions',
        title: 'Open Beginner Guide & Help',
        subtitle: 'Simple step-by-step answers in plain language',
        keywords: 'help guide faq how to tutorial beginner simple',
        icon: <HelpCircle className="h-4 w-4 text-[#A78BFA]" />,
        onRun: () => {
          onClose();
          onOpenHelp();
        },
      },
      {
        id: 'nav-connect',
        group: 'Pages & Tools',
        title: 'VPN Home & Connect',
        subtitle: 'Main dashboard, quick goals, and connection switch',
        keywords: 'home connect dashboard main status',
        icon: <ShieldCheck className="h-4 w-4 text-[#00E5FF]" />,
        onRun: () => {
          onNavigate('connect');
          onClose();
        },
      },
      {
        id: 'nav-servers',
        group: 'Pages & Tools',
        title: 'All VPN Countries & Servers',
        subtitle: 'Browse free and Pro locations worldwide',
        keywords: 'countries servers locations list geo free pro streaming gaming',
        icon: <Globe className="h-4 w-4 text-[#00E5FF]" />,
        onRun: () => {
          onNavigate('servers');
          onClose();
        },
      },
      {
        id: 'nav-speed',
        group: 'Pages & Tools',
        title: 'Speed Check Lab',
        subtitle: 'Test download, upload, ping, and 4K streaming readiness',
        keywords: 'speed test ping download upload bandwidth mbps slow fast',
        icon: <Gauge className="h-4 w-4 text-[#00E5FF]" />,
        onRun: () => {
          onNavigate('speed');
          onClose();
        },
      },
      {
        id: 'nav-ip',
        group: 'Pages & Tools',
        title: 'My IP & Privacy Checkup',
        subtitle: 'See your current IP, ISP, country, and run a 1-click leak check',
        keywords: 'my ip address what is my ip leak dns webrtc probe ipv6 audit checkup',
        icon: <Fingerprint className="h-4 w-4 text-[#00E5FF]" />,
        onRun: () => {
          onNavigate('ipcheck');
          onClose();
        },
      },
      {
        id: 'nav-apps',
        group: 'Pages & Tools',
        title: 'TV, Phone & Computer Apps',
        subtitle: 'Install on Android TV, Apple TV, iPhone, Android, Windows, Mac & Routers',
        keywords: 'install download app tv smart tv android iphone windows mac linux router pwa qr code scan wireguard',
        icon: <Tv className="h-4 w-4 text-[#00E5FF]" />,
        onRun: () => {
          onNavigate('apps');
          onClose();
        },
      },
      {
        id: 'nav-security',
        group: 'Pages & Tools',
        title: 'Security, DNS & Wi-Fi Rules',
        subtitle: 'Kill switch, ad blocker, trusted Wi-Fi names, and protocols',
        keywords: 'security dns adguard quad9 cloudflare doh wireguard openvpn stealth wifi split tunnel kill switch',
        icon: <SlidersHorizontal className="h-4 w-4 text-[#00E5FF]" />,
        onRun: () => {
          onNavigate('security');
          onClose();
        },
      },
      {
        id: 'nav-account',
        group: 'Pages & Tools',
        title: 'Account, Devices & Keys',
        subtitle: 'Edit @username, manage connected devices, receipts & alerts',
        keywords: 'account profile username devices wireguard key receipts notifications',
        icon: <UserIcon className="h-4 w-4 text-[#00E5FF]" />,
        onRun: () => {
          onNavigate('account');
          onClose();
        },
      },
      {
        id: 'nav-plans',
        group: 'Pages & Tools',
        title: 'Plans, Pricing & Coupons',
        subtitle: 'Compare Free VPN vs Pro, apply coupon codes, or pay via Card/Crypto',
        keywords: 'plans pricing upgrade pro free coupon discount crypto payment billing',
        icon: <CreditCard className="h-4 w-4 text-[#A78BFA]" />,
        onRun: () => {
          onNavigate('plans');
          onClose();
        },
      },
      {
        id: 'nav-affiliate',
        group: 'Pages & Tools',
        title: 'Affiliate & Refer Friends',
        subtitle: 'Share your invite link and earn rewards',
        keywords: 'refer invite affiliate earn reward link friend payout',
        icon: <Gift className="h-4 w-4 text-[#A78BFA]" />,
        onRun: () => {
          onNavigate('affiliate');
          onClose();
        },
      },
      {
        id: 'nav-support',
        group: 'Pages & Tools',
        title: 'Support & Report Issue',
        subtitle: 'Send a help ticket or view admin replies',
        keywords: 'support help ticket bug problem contact customer service',
        icon: <LifeBuoy className="h-4 w-4 text-[#00E5FF]" />,
        onRun: () => {
          onNavigate('support');
          onClose();
        },
      },
    ];

    if (isAdmin) {
      list.push({
        id: 'nav-admin',
        group: 'Pages & Tools',
        title: 'Admin Console',
        subtitle: 'Manage servers, users, payments, coupons & broadcasts',
        keywords: 'admin console panel users coupons payments servers',
        icon: <ShieldCheck className="h-4 w-4 text-[#00E5FF]" />,
        onRun: () => {
          onNavigate('admin');
          onClose();
        },
      });
    }

    for (const srv of servers.filter((s) => s.status === 'online')) {
      list.push({
        id: `srv-${srv.id}`,
        group: 'Countries',
        title: `${srv.flag} ${srv.country} — ${srv.city}`,
        subtitle: `${srv.continent || 'Global'} · ${srv.pingMs} ms · Free & Pro 10G`,
        keywords: `${srv.country} ${srv.city} ${srv.regionCode} ${srv.continent || ''} ${srv.tags.join(' ')} free pro`,
        icon: <Globe className="h-4 w-4 text-[#00E5FF]" />,
        badge: currentPlan === 'pro' ? 'Pro 10G' : 'Free · Pro',
        onRun: () => {
          onSelectServerAndGo(srv);
          onClose();
        },
      });
    }

    for (const lang of LANGUAGE_OPTIONS) {
      list.push({
        id: `lang-${lang.code}`,
        group: 'Languages',
        title: `Language: ${lang.label}`,
        subtitle:
          securitySettings.language === lang.code
            ? 'Currently active language'
            : 'Switch website and app language immediately',
        keywords: `language translate ${lang.label} ${lang.code}`,
        icon: <Languages className="h-4 w-4 text-[#00E5FF]" />,
        badge: securitySettings.language === lang.code ? 'Active' : undefined,
        onRun: () => {
          onChangeLanguage(lang.code);
          onClose();
        },
      });
    }

    return list;
  }, [
    connectionState,
    currentPlan,
    isAdmin,
    onApplyRecommendedSafety,
    onChangeLanguage,
    onClose,
    onConnectFastest,
    onNavigate,
    onOpenHelp,
    onSelectServerAndGo,
    onToggleConnection,
    securitySettings.language,
    servers,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      return items.filter(
        (item) =>
          item.group === 'Quick Actions' ||
          item.group === 'Pages & Tools' ||
          item.id === 'srv-de-fra' ||
          item.id === 'srv-us-nyc' ||
          item.id === 'srv-sg-sin' ||
          item.id === 'srv-jp-tyo'
      );
    }
    return items
      .filter(
        (item) =>
          item.title.toLowerCase().includes(q) ||
          item.subtitle.toLowerCase().includes(q) ||
          item.keywords.toLowerCase().includes(q)
      )
      .slice(0, 18);
  }, [items, query]);

  const grouped = useMemo(() => {
    const map = new Map<QuickItem['group'], QuickItem[]>();
    for (const item of filtered) {
      const existing = map.get(item.group) || [];
      existing.push(item);
      map.set(item.group, existing);
    }
    return Array.from(map.entries());
  }, [filtered]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/75 px-3 pt-12 sm:pt-20 pb-6 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Quick search and jump menu"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl overflow-hidden rounded-2xl border border-white/15 bg-[#0E1420] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-white/[0.08] px-4 py-3">
          <Search className="h-4 w-4 shrink-0 text-[#00E5FF]" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Find a country, tool, language, or setting (e.g., Japan, TV, IP, Speed)..."
            aria-label="Search ZenoPass features and countries"
            className="h-9 flex-1 bg-transparent text-sm text-white placeholder:text-slate-500 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close quick search"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 text-slate-300 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[65vh] overflow-y-auto p-3 space-y-4">
          {grouped.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-400">
              No matches for "{query}". Try searching a country name, "TV", "IP", "Speed", or "Language".
            </div>
          ) : (
            grouped.map(([groupName, groupItems]) => (
              <div key={groupName} className="space-y-1">
                <div className="px-2.5 text-[11px] font-semibold text-slate-500">{groupName}</div>
                <div className="space-y-1">
                  {groupItems.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={item.onRun}
                      className="flex w-full min-h-[48px] items-center justify-between gap-3 rounded-xl px-3 py-2 text-left hover:bg-white/[0.05] transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-[#090D16]">
                          {item.icon}
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-white truncate">{item.title}</div>
                          <div className="text-xs text-slate-400 truncate">{item.subtitle}</div>
                        </div>
                      </div>
                      {item.badge && (
                        <span className="shrink-0 text-xs font-mono text-[#00E5FF]">
                          {item.badge}
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>

        <div className="flex items-center justify-between border-t border-white/[0.08] bg-[#090D16] px-4 py-2.5 text-[11px] text-slate-400">
          <span>Tap any result to jump straight there</span>
          <span className="hidden sm:inline font-mono">Esc to close · Ctrl+K anytime</span>
        </div>
      </div>
    </div>
  );
};
