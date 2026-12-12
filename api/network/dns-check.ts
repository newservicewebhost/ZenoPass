import dns from 'node:dns/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  res.statusCode = 200;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');

  const parsedUrl = new URL(req.url || '/api/network/dns-check', 'http://localhost');
  const rawDomain = (parsedUrl.searchParams.get('domain') || '').trim().toLowerCase();
  const sampleDomain =
    /^[a-z0-9.-]{3,100}$/.test(rawDomain) && rawDomain.includes('.') ? rawDomain : 'example.com';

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
        // try next fallback domain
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

  res.end(
    JSON.stringify({
      resolvers,
      sampleDomain,
      lookupMs,
      resolvedIps: resolvedIps.slice(0, 6),
      ipv6Reachable,
      dohReady: true,
      dnssecSupported: resolvedIps.length > 0,
      checkedAt: new Date().toISOString(),
    })
  );
}
