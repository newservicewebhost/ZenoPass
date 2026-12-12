import type { IncomingMessage, ServerResponse } from 'node:http';
import net from 'node:net';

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

function getHeaderString(req: IncomingMessage, key: string): string {
  const val = req.headers[key];
  if (typeof val === 'string') return val;
  if (Array.isArray(val) && val.length > 0) return String(val[0]);
  return '';
}

function extractClientIp(req: IncomingMessage): string {
  const candidates: string[] = [];
  const headerKeys = [
    'x-vercel-forwarded-for',
    'cf-connecting-ip',
    'true-client-ip',
    'fastly-client-ip',
    'x-real-ip',
    'x-client-ip',
  ];

  for (const key of headerKeys) {
    const val = getHeaderString(req, key);
    if (val.trim()) {
      for (const part of val.split(',')) {
        candidates.push(part);
      }
    }
  }

  const forwarded = getHeaderString(req, 'x-forwarded-for');
  if (forwarded.trim()) {
    for (const part of forwarded.split(',')) {
      candidates.push(part);
    }
  }

  if (req.socket?.remoteAddress) {
    candidates.push(req.socket.remoteAddress);
  }

  for (const raw of candidates) {
    const valid = normalizeIpCandidate(raw);
    if (valid) return valid;
  }

  return '127.0.0.1';
}

function detectDeviceHint(userAgent: string): string {
  const ua = userAgent.toLowerCase();
  if (!ua) return 'Unknown Client';
  if (
    ua.includes('smart-tv') ||
    ua.includes('smarttv') ||
    ua.includes('android tv') ||
    ua.includes('googletv') ||
    ua.includes('tizen') ||
    ua.includes('web0s')
  ) {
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
    // fallback below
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
    // ignore timeout
  }

  return { isLocalNetwork: false };
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  res.statusCode = 200;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');

  const detectedIp = extractClientIp(req);
  const ipVersion = detectedIp.includes(':') ? 'IPv6' : 'IPv4';
  const forwardedProto = getHeaderString(req, 'x-forwarded-proto');
  const tlsEncrypted = forwardedProto.includes('https');
  const forwardedRaw =
    getHeaderString(req, 'x-vercel-forwarded-for') || getHeaderString(req, 'x-forwarded-for');
  const forwardedChainLength = forwardedRaw.trim() ? forwardedRaw.split(',').length : 1;
  const proxyHeaderDetected = Boolean(
    getHeaderString(req, 'x-forwarded-for') ||
      getHeaderString(req, 'x-vercel-forwarded-for') ||
      getHeaderString(req, 'cf-connecting-ip') ||
      getHeaderString(req, 'x-real-ip')
  );
  const acceptLangRaw = getHeaderString(req, 'accept-language');
  const acceptLanguage = acceptLangRaw ? acceptLangRaw.split(',')[0].trim() : 'en-US';
  const deviceHint = detectDeviceHint(getHeaderString(req, 'user-agent'));

  const vercelCity = decodeURIComponentSafe(getHeaderString(req, 'x-vercel-ip-city'));
  const vercelCountry = decodeURIComponentSafe(getHeaderString(req, 'x-vercel-ip-country-region'))
    ? getHeaderString(req, 'x-vercel-ip-country')
    : getHeaderString(req, 'x-vercel-ip-country');
  const vercelTz = getHeaderString(req, 'x-vercel-ip-timezone');

  const geo = await resolveGeoInfo(detectedIp);

  res.end(
    JSON.stringify({
      detectedIp,
      ipVersion,
      tlsEncrypted,
      httpVersion: req.httpVersion || '2.0',
      host: getHeaderString(req, 'host') || 'zenopass.vercel.app',
      acceptLanguage,
      forwardedChainLength,
      deviceHint,
      proxyHeaderDetected,
      city: geo.city || vercelCity || undefined,
      country: geo.country || vercelCountry || undefined,
      countryCode: geo.countryCode || vercelCountry || undefined,
      isp: geo.isp,
      asn: geo.asn,
      timezone: geo.timezone || vercelTz || undefined,
      isLocalNetwork: geo.isLocalNetwork,
      timestamp: new Date().toISOString(),
    })
  );
}

function decodeURIComponentSafe(val: string): string {
  if (!val) return '';
  try {
    return decodeURIComponent(val);
  } catch {
    return val;
  }
}
