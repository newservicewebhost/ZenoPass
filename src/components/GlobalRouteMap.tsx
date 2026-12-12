import React, { useMemo, useState } from 'react';
import { ConnectionState, RealIpInfo, VpnServer } from '../types/vpn';
import { detectClientOriginCoords } from '../utils/geoRegion';

interface GlobalRouteMapProps {
  servers: VpnServer[];
  selectedServer: VpnServer;
  entryServer?: VpnServer;
  multiHopEnabled: boolean;
  connectionState: ConnectionState;
  realIpInfo?: RealIpInfo | null;
  onSelectServer: (server: VpnServer) => void;
}

// Accurate equirectangular-style normalized coordinates within 800x340 viewBox
const SERVER_COORDS: Record<string, { x: number; y: number }> = {
  // Americas
  'us-nyc': { x: 228, y: 122 },
  'ca-yyz': { x: 214, y: 112 },
  'mx-mex': { x: 184, y: 162 },
  'cr-sjo': { x: 204, y: 182 },
  'pa-pty': { x: 214, y: 188 },
  'co-bog': { x: 230, y: 202 },
  'pe-lim': { x: 224, y: 228 },
  'cl-scl': { x: 236, y: 274 },
  'ar-eze': { x: 258, y: 282 },
  'br-gru': { x: 294, y: 248 },
  // Europe
  'ie-dub': { x: 374, y: 88 },
  'uk-lon': { x: 388, y: 92 },
  'pt-lis': { x: 372, y: 120 },
  'es-mad': { x: 382, y: 118 },
  'fr-par': { x: 396, y: 102 },
  'be-bru': { x: 400, y: 94 },
  'nl-ams': { x: 404, y: 88 },
  'de-fra': { x: 414, y: 96 },
  'ch-zrh': { x: 412, y: 106 },
  'it-mil': { x: 418, y: 112 },
  'at-vie': { x: 426, y: 102 },
  'cz-prg': { x: 424, y: 95 },
  'dk-cph': { x: 418, y: 78 },
  'no-osl': { x: 414, y: 66 },
  'se-sto': { x: 432, y: 70 },
  'fi-hel': { x: 448, y: 66 },
  'pl-waw': { x: 438, y: 92 },
  'ro-otp': { x: 452, y: 110 },
  'gr-ath': { x: 446, y: 126 },
  'ua-iev': { x: 462, y: 96 },
  // Middle East & Africa
  'ma-cmn': { x: 376, y: 138 },
  'ng-los': { x: 406, y: 196 },
  'za-jnb': { x: 460, y: 264 },
  'ke-nbo': { x: 486, y: 210 },
  'eg-cai': { x: 468, y: 146 },
  'tr-ist': { x: 462, y: 118 },
  'il-tlv': { x: 478, y: 142 },
  'jo-amm': { x: 484, y: 146 },
  'ge-tbs': { x: 492, y: 112 },
  'sa-ruh': { x: 498, y: 158 },
  'kw-kwi': { x: 506, y: 148 },
  'qa-doh': { x: 514, y: 156 },
  'ae-dxb': { x: 520, y: 156 },
  'om-mct': { x: 528, y: 166 },
  // Asia-Pacific
  'kz-ala': { x: 562, y: 106 },
  'pk-khi': { x: 548, y: 156 },
  'in-bom': { x: 564, y: 170 },
  'bd-dac': { x: 598, y: 158 },
  'th-bkk': { x: 622, y: 178 },
  'vn-sgn': { x: 638, y: 186 },
  'my-kul': { x: 628, y: 196 },
  'sg-sin': { x: 634, y: 204 },
  'id-cgk': { x: 642, y: 218 },
  'hk-hkg': { x: 656, y: 160 },
  'tw-tpe': { x: 672, y: 156 },
  'ph-mnl': { x: 672, y: 182 },
  'kr-icn': { x: 676, y: 126 },
  'jp-tyo': { x: 704, y: 128 },
  'au-syd': { x: 726, y: 274 },
  'nz-akl': { x: 766, y: 294 },
};

function getContinentFallbackCoords(continent?: string): { x: number; y: number } {
  switch (continent) {
    case 'Americas':
      return { x: 230, y: 145 };
    case 'Middle East & Africa':
      return { x: 486, y: 184 };
    case 'Asia-Pacific':
      return { x: 642, y: 166 };
    default:
      return { x: 412, y: 98 };
  }
}

function buildArcPath(p1: { x: number; y: number }, p2: { x: number; y: number }): string {
  const mx = (p1.x + p2.x) / 2;
  const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
  const lift = Math.min(72, Math.max(18, dist * 0.24));
  const my = Math.min(p1.y, p2.y) - lift;
  return `M ${p1.x} ${p1.y} Q ${mx} ${my} ${p2.x} ${p2.y}`;
}

export const GlobalRouteMap: React.FC<GlobalRouteMapProps> = ({
  servers,
  selectedServer,
  entryServer,
  multiHopEnabled,
  connectionState,
  realIpInfo,
  onSelectServer,
}) => {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const clientOrigin = useMemo(() => detectClientOriginCoords(realIpInfo), [realIpInfo]);

  const getCoords = (server: VpnServer) =>
    SERVER_COORDS[server.id] ?? getContinentFallbackCoords(server.continent);

  const exitPoint = getCoords(selectedServer);
  const entryPoint =
    multiHopEnabled && entryServer && entryServer.id !== selectedServer.id
      ? getCoords(entryServer)
      : null;

  const isProtected = connectionState === 'protected';
  const isConnecting = connectionState === 'connecting';

  const hoveredServer = hoveredId ? servers.find((s) => s.id === hoveredId) : null;

  return (
    <div className="relative w-full overflow-hidden rounded-xl border border-white/[0.06] bg-[#070B12]">
      {/* Subtle coordinate grid backdrop */}
      <svg
        viewBox="0 0 800 340"
        className="w-full h-44 sm:h-52 lg:h-56 select-none block"
        role="img"
        aria-label={`Global VPN network map showing route to ${selectedServer.city}, ${selectedServer.country}`}
      >
        <defs>
          <radialGradient id="mapGlow" cx="50%" cy="45%" r="55%">
            <stop offset="0%" stopColor="rgba(0, 229, 255, 0.08)" />
            <stop offset="100%" stopColor="rgba(7, 11, 18, 0)" />
          </radialGradient>
          <linearGradient id="routeArcGrad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#7C3AED" />
            <stop offset="100%" stopColor="#00E5FF" />
          </linearGradient>
          <pattern id="dotGrid" width="16" height="16" patternUnits="userSpaceOnUse">
            <circle cx="1.5" cy="1.5" r="0.85" fill="rgba(148, 163, 184, 0.14)" />
          </pattern>
        </defs>

        <rect width="800" height="340" fill="#070B12" />
        <rect width="800" height="340" fill="url(#dotGrid)" />
        <rect width="800" height="340" fill="url(#mapGlow)" />

        {/* Stylized Continents Silhouette */}
        <g fill="#121A2A" stroke="rgba(255,255,255,0.07)" strokeWidth="1" strokeLinejoin="round">
          {/* North America */}
          <path d="M98,64 L172,56 L226,74 L268,94 L256,122 L226,144 L208,168 L182,174 L154,154 L132,126 L104,96 Z" />
          {/* Greenland */}
          <path d="M276,34 L326,30 L338,54 L298,66 Z" />
          {/* South America */}
          <path d="M236,192 L284,196 L326,228 L314,268 L280,312 L254,306 L244,260 L226,218 Z" />
          {/* Europe */}
          <path d="M368,64 L436,52 L476,66 L464,104 L434,118 L398,122 L374,114 L378,88 Z" />
          {/* Africa */}
          <path d="M382,138 L442,136 L496,158 L508,196 L484,242 L462,282 L434,274 L416,222 L376,184 Z" />
          {/* Middle East & Asia */}
          <path d="M472,62 L614,50 L722,74 L738,112 L696,148 L652,188 L602,192 L564,186 L534,162 L494,160 L476,124 Z" />
          {/* SE Asia Islands */}
          <path d="M622,202 L658,204 L678,220 L640,224 Z" />
          {/* Japan */}
          <path d="M702,110 L718,118 L710,140 L696,134 Z" />
          {/* Australia */}
          <path d="M668,244 L732,238 L754,268 L732,298 L674,290 Z" />
        </g>

        {/* Latitude / Equator Subtle Hairline */}
        <line
          x1="0"
          y1="196"
          x2="800"
          y2="196"
          stroke="rgba(255,255,255,0.04)"
          strokeDasharray="4 6"
        />

        {/* Geodesic Route Line */}
        {entryPoint ? (
          <>
            <path
              d={buildArcPath(clientOrigin, entryPoint)}
              fill="none"
              stroke={isProtected || isConnecting ? '#7C3AED' : 'rgba(148,163,184,0.3)'}
              strokeWidth="2"
              strokeDasharray="5 5"
              className={isProtected || isConnecting ? 'animate-zeno-route' : ''}
            />
            <path
              d={buildArcPath(entryPoint, exitPoint)}
              fill="none"
              stroke={isProtected || isConnecting ? 'url(#routeArcGrad)' : 'rgba(148,163,184,0.35)'}
              strokeWidth="2.2"
              strokeDasharray="6 6"
              className={isProtected || isConnecting ? 'animate-zeno-route' : ''}
            />
          </>
        ) : (
          <path
            d={buildArcPath(clientOrigin, exitPoint)}
            fill="none"
            stroke={isProtected || isConnecting ? 'url(#routeArcGrad)' : 'rgba(148,163,184,0.35)'}
            strokeWidth={isProtected ? '2.4' : '1.6'}
            strokeDasharray="6 6"
            className={isProtected || isConnecting ? 'animate-zeno-route' : ''}
          />
        )}

        {/* All Global Server Nodes */}
        {servers.map((server) => {
          const pt = getCoords(server);
          const isExit = server.id === selectedServer.id;
          const isEntry = entryServer && multiHopEnabled && server.id === entryServer.id;
          const isHovered = hoveredId === server.id;

          return (
            <g
              key={server.id}
              onClick={() => onSelectServer(server)}
              onMouseEnter={() => setHoveredId(server.id)}
              onMouseLeave={() => setHoveredId((prev) => (prev === server.id ? null : prev))}
              className="cursor-pointer"
            >
              <title>
                {server.country} — {server.city} ({server.pingMs} ms ·{' '}
                {server.tier === 'free' ? 'Free' : 'Pro'})
              </title>

              {/* Generous invisible hit area */}
              <circle cx={pt.x} cy={pt.y} r={11} fill="transparent" />

              {isExit && (
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={isProtected ? 12 : 9}
                  fill={isProtected ? 'rgba(0, 229, 255, 0.16)' : 'rgba(255, 255, 255, 0.06)'}
                  stroke={isProtected ? '#00E5FF' : 'rgba(255,255,255,0.35)'}
                  strokeWidth="1.2"
                />
              )}

              {isEntry && !isExit && (
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={9}
                  fill="rgba(124, 58, 237, 0.18)"
                  stroke="#7C3AED"
                  strokeWidth="1.2"
                />
              )}

              <circle
                cx={pt.x}
                cy={pt.y}
                r={isExit ? 4.5 : isEntry ? 4 : isHovered ? 4 : 2.6}
                fill={
                  isExit
                    ? '#00E5FF'
                    : isEntry
                      ? '#A78BFA'
                      : server.tier === 'free'
                        ? '#38BDF8'
                        : '#64748B'
                }
              />
            </g>
          );
        })}

        {/* Local Client Origin Marker */}
        <g>
          <circle cx={clientOrigin.x} cy={clientOrigin.y} r="5.5" fill="rgba(255,255,255,0.12)" />
          <circle cx={clientOrigin.x} cy={clientOrigin.y} r="2.5" fill="#F8FAFC" />
        </g>
      </svg>

      {/* Subtle Map Legend & Active Node Readout Overlay */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] bg-[#090D16]/95 px-3.5 py-2 text-[11px]">
        <div className="flex items-center gap-3 text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#38BDF8]" />
            <span>Free Nodes</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-slate-500" />
            <span>Pro Global</span>
          </span>
          {multiHopEnabled && entryServer && (
            <span className="inline-flex items-center gap-1.5 text-[#C4B5FD]">
              <span className="h-2 w-2 rounded-full bg-[#7C3AED]" />
              <span>Entry: {entryServer.regionCode}</span>
            </span>
          )}
        </div>

        <div className="font-mono text-slate-300 truncate tabular-nums">
          {hoveredServer ? (
            <>
              {hoveredServer.flag} {hoveredServer.city} ·{' '}
              <span className="text-[#00E5FF]">{hoveredServer.pingMs} ms</span>
            </>
          ) : (
            <>
              Exit: {selectedServer.flag} {selectedServer.city} ({selectedServer.regionCode}) ·{' '}
              <span className="text-[#00E5FF]">{selectedServer.pingMs} ms</span>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
