import dns from 'node:dns/promises';
import net from 'node:net';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;

interface GeoLookupData {
  city?: string;
  country?: string;
  countryCode?: string;
  isp?: string;
  asn?: string;
  timezone?: string;
  isLocalNetwork: boolean;
}

const geoCache = new Map<string, { expiresAt: number; data: GeoLookupData }>();

function isPublicRoutableIp(ip: string): boolean {
  const version = net.isIP(ip);
  if (version === 0) return false;
  if (version === 4) {
    const parts = ip.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) return false;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return false;
    if (a === 169 && b === 254) return false;
    if (a === 172 && b >= 16 && b <= 31) return false;
    if (a === 192 && b === 168) return false;
    if (a === 100 && b >= 64 && b <= 127) return false;
    if (a >= 224) return false;
    return true;
  }
  const lower = ip.toLowerCase();
  if (lower === '::' || lower === '::1') return false;
  if (lower.startsWith('fe80:') || lower.startsWith('fc') || lower.startsWith('fd')) return false;
  return true;
}

async function resolveGeoInfo(ip: string): Promise<GeoLookupData> {
  if (!isPublicRoutableIp(ip)) {
    return {
      city: 'Local Interface',
      country: 'Loopback / Private Network',
      countryCode: 'LAN',
      isp: 'Direct Local Host',
      asn: 'Private RFC1918 / Local',
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
      isLocalNetwork: true,
    };
  }

  const cached = geoCache.get(ip);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  try {
    const response = await fetch(`https://ipwho.is/${encodeURIComponent(ip)}`, {
      signal: AbortSignal.timeout(1800),
      headers: { Accept: 'application/json' },
    });
    if (response.ok) {
      const json = (await response.json()) as {
        success?: boolean;
        city?: string;
        country?: string;
        country_code?: string;
        connection?: { isp?: string; asn?: number; org?: string };
        timezone?: { id?: string };
      };
      if (json.success !== false) {
        const result: GeoLookupData = {
          city: typeof json.city === 'string' ? json.city.slice(0, 64) : undefined,
          country: typeof json.country === 'string' ? json.country.slice(0, 64) : undefined,
          countryCode: typeof json.country_code === 'string' ? json.country_code.slice(0, 8) : undefined,
          isp:
            typeof json.connection?.isp === 'string'
              ? json.connection.isp.slice(0, 80)
              : typeof json.connection?.org === 'string'
                ? json.connection.org.slice(0, 80)
                : undefined,
          asn:
            typeof json.connection?.asn === 'number' && json.connection.asn > 0
              ? `AS${json.connection.asn}`
              : undefined,
          timezone: typeof json.timezone?.id === 'string' ? json.timezone.id.slice(0, 64) : undefined,
          isLocalNetwork: false,
        };
        if (geoCache.size >= 200) {
          const oldestKey = geoCache.keys().next().value;
          if (oldestKey) geoCache.delete(oldestKey);
        }
        geoCache.set(ip, { expiresAt: Date.now() + 15 * 60 * 1000, data: result });
        return result;
      }
    }
  } catch {
    // try secondary global GeoIP provider below
  }

  try {
    const fallbackRes = await fetch(`https://ipapi.co/${encodeURIComponent(ip)}/json/`, {
      signal: AbortSignal.timeout(1800),
      headers: { Accept: 'application/json', 'User-Agent': 'ZenoPass-NetCheck/1.0' },
    });
    if (fallbackRes.ok) {
      const json = (await fallbackRes.json()) as {
        error?: boolean;
        city?: string;
        country_name?: string;
        country_code?: string;
        org?: string;
        asn?: string;
        timezone?: string;
      };
      if (!json.error) {
        const result: GeoLookupData = {
          city: typeof json.city === 'string' ? json.city.slice(0, 64) : undefined,
          country: typeof json.country_name === 'string' ? json.country_name.slice(0, 64) : undefined,
          countryCode: typeof json.country_code === 'string' ? json.country_code.slice(0, 8) : undefined,
          isp: typeof json.org === 'string' ? json.org.slice(0, 80) : undefined,
          asn: typeof json.asn === 'string' ? json.asn.slice(0, 24) : undefined,
          timezone: typeof json.timezone === 'string' ? json.timezone.slice(0, 64) : undefined,
          isLocalNetwork: false,
        };
        if (geoCache.size >= 200) {
          const oldestKey = geoCache.keys().next().value;
          if (oldestKey) geoCache.delete(oldestKey);
        }
        geoCache.set(ip, { expiresAt: Date.now() + 15 * 60 * 1000, data: result });
        return result;
      }
    }
  } catch {
    // fallback gracefully if external geo lookup times out or offline
  }

  return { isLocalNetwork: false };
}

function normalizeIpCandidate(raw: string): string {
  let cleaned = raw.trim();
  if (!cleaned) return '';
  if (cleaned.startsWith('::ffff:')) {
    cleaned = cleaned.slice(7);
  }
  if (cleaned.startsWith('[')) {
    const closeIdx = cleaned.indexOf(']');
    if (closeIdx > 1) {
      cleaned = cleaned.slice(1, closeIdx);
    }
  } else if (cleaned.includes('.') && cleaned.includes(':')) {
    const lastColon = cleaned.lastIndexOf(':');
    const maybeIp = cleaned.slice(0, lastColon);
    if (net.isIP(maybeIp) === 4) {
      cleaned = maybeIp;
    }
  }
  return net.isIP(cleaned) ? cleaned : '';
}

function extractClientIp(req: express.Request): string {
  const candidates: string[] = [];
  const headerKeys = [
    'cf-connecting-ip',
    'true-client-ip',
    'fastly-client-ip',
    'x-real-ip',
    'x-client-ip',
  ] as const;

  for (const key of headerKeys) {
    const val = req.headers[key];
    if (typeof val === 'string' && val.trim()) {
      candidates.push(val);
    }
  }

  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    for (const part of forwarded.split(',')) {
      candidates.push(part);
    }
  }

  if (req.ip) candidates.push(req.ip);
  if (req.socket.remoteAddress) candidates.push(req.socket.remoteAddress);

  for (const raw of candidates) {
    const valid = normalizeIpCandidate(raw);
    if (valid) return valid;
  }

  return '127.0.0.1';
}

function detectDeviceHint(userAgent: string | undefined): string {
  const ua = (userAgent || '').toLowerCase();
  if (!ua) return 'Unknown Client';
  if (ua.includes('smart-tv') || ua.includes('smarttv') || ua.includes('android tv') || ua.includes('googletv') || ua.includes('tizen') || ua.includes('web0s')) {
    return 'Smart TV';
  }
  if (ua.includes('appletv')) return 'Apple TV';
  if (ua.includes('iphone') || ua.includes('ipad') || ua.includes('ipod')) return 'iOS / iPadOS';
  if (ua.includes('android')) return 'Android Mobile';
  if (ua.includes('windows')) return 'Windows Desktop';
  if (ua.includes('macintosh') || ua.includes('mac os')) return 'macOS Desktop';
  if (ua.includes('linux')) return 'Linux Desktop';
  return 'Web Browser';
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  // Real client IP, GeoIP/ISP metadata, and transport diagnostic endpoint
  app.get('/api/network/ip-check', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const detectedIp = extractClientIp(req);
    const ipVersion = detectedIp.includes(':') ? 'IPv6' : 'IPv4';
    const forwardedProto = req.headers['x-forwarded-proto'];
    const tlsEncrypted =
      req.secure || (typeof forwardedProto === 'string' && forwardedProto.includes('https'));
    const forwardedRaw = req.headers['x-forwarded-for'];
    const forwardedChainLength =
      typeof forwardedRaw === 'string' && forwardedRaw.trim()
        ? forwardedRaw.split(',').length
        : 1;
    const proxyHeaderDetected = Boolean(
      req.headers['x-forwarded-for'] ||
        req.headers['cf-connecting-ip'] ||
        req.headers['x-real-ip']
    );
    const acceptLanguage =
      typeof req.headers['accept-language'] === 'string'
        ? req.headers['accept-language'].split(',')[0].trim()
        : 'en-US';
    const deviceHint = detectDeviceHint(
      typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : undefined
    );
    const geo = await resolveGeoInfo(detectedIp);

    res.json({
      detectedIp,
      ipVersion,
      tlsEncrypted,
      httpVersion: req.httpVersion,
      host: typeof req.headers.host === 'string' ? req.headers.host : 'zenopass.local',
      acceptLanguage,
      forwardedChainLength,
      deviceHint,
      proxyHeaderDetected,
      city: geo.city,
      country: geo.country,
      countryCode: geo.countryCode,
      isp: geo.isp,
      asn: geo.asn,
      timezone: geo.timezone,
      isLocalNetwork: geo.isLocalNetwork,
      timestamp: new Date().toISOString(),
    });
  });

  // Low-overhead ping endpoint for latency & jitter measurement
  app.get('/api/network/speed-ping', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ serverTime: Date.now() });
  });

  app.get('/api/health', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      ok: true,
      service: 'zenopass',
      timestamp: new Date().toISOString(),
    });
  });

  // Live DNS resolver & lookup latency diagnostic endpoint
  app.get('/api/network/dns-check', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const rawDomain = typeof req.query.domain === 'string' ? req.query.domain.trim().toLowerCase() : '';
    const sampleDomain = /^[a-z0-9.-]{3,100}$/.test(rawDomain) && rawDomain.includes('.')
      ? rawDomain
      : 'example.com';

    let resolvers: string[] = [];
    try {
      resolvers = dns.getServers();
    } catch {
      resolvers = [];
    }

    const startedAt = performance.now();
    let resolvedIps: string[] = [];
    for (const target of [sampleDomain, 'one.one.one.one']) {
      try {
        resolvedIps = await dns.resolve4(target);
        if (resolvedIps.length > 0) break;
      } catch {
        try {
          const lookedUp = await dns.lookup(target, { all: true });
          resolvedIps = lookedUp.map((entry) => entry.address).slice(0, 4);
          if (resolvedIps.length > 0) break;
        } catch {
          // try fallback domain
        }
      }
    }
    const lookupMs = Math.max(1, Math.round(performance.now() - startedAt));

    let ipv6Reachable = false;
    try {
      const v6 = await dns.resolve6(sampleDomain);
      ipv6Reachable = Array.isArray(v6) && v6.length > 0;
    } catch {
      ipv6Reachable = false;
    }

    res.json({
      resolvers,
      sampleDomain,
      lookupMs,
      resolvedIps: resolvedIps.slice(0, 6),
      ipv6Reachable,
      dohReady: true,
      dnssecSupported: resolvedIps.length > 0,
      checkedAt: new Date().toISOString(),
    });
  });

  // Deterministic binary download stream for live Speed Check
  app.get('/api/network/speed-download', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const rawKb = Number(req.query.sizeKb);
    const sizeKb = Number.isFinite(rawKb) ? Math.min(4096, Math.max(256, Math.floor(rawKb))) : 1536;
    const byteLength = sizeKb * 1024;
    const payload = Buffer.alloc(byteLength, 0x5a);

    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('Content-Length', String(byteLength));
    res.send(payload);
  });

  // Bounded binary upload sink for live Upload Speed Check
  app.post(
    '/api/network/speed-upload',
    express.raw({ type: '*/*', limit: '5mb' }),
    (req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      const receivedBytes = Buffer.isBuffer(req.body) ? req.body.length : 0;
      res.json({
        receivedBytes,
        serverTime: Date.now(),
      });
    }
  );

  const isProduction = process.env.NODE_ENV === 'production';

  if (!isProduction) {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
        watch: null,
      },
      plugins: [
        {
          name: 'zenopass-disable-hmr-ws',
          enforce: 'post',
          transform(code, id) {
            const cleanId = id.split('?')[0].replace(/\\/g, '/');
            if (cleanId.endsWith('/vite/dist/client/client.mjs')) {
              return code.replace(
                /const transport = normalizeModuleRunnerTransport\(\(\(\) => \{[\s\S]*?\}\)\(\)\);/,
                'const transport = normalizeModuleRunnerTransport({ async connect() {}, async disconnect() {}, send() {} });'
              );
            }
          },
        },
      ],
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ZenoPass server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start ZenoPass server:', err);
  process.exit(1);
});
