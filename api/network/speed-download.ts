import type { IncomingMessage, ServerResponse } from 'node:http';

export default function handler(req: IncomingMessage, res: ServerResponse): void {
  const parsedUrl = new URL(req.url || '/api/network/speed-download', 'http://localhost');
  const rawKb = Number(parsedUrl.searchParams.get('sizeKb'));
  // Cap at 4096 KB to stay comfortably within Vercel serverless payload limits
  const sizeKb = Number.isFinite(rawKb) ? Math.min(4096, Math.max(256, Math.floor(rawKb))) : 1536;
  const byteLength = sizeKb * 1024;
  const payload = Buffer.alloc(byteLength, 0x5a);

  res.statusCode = 200;
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'application/octet-stream');
  res.setHeader('Content-Length', String(byteLength));
  res.end(payload);
}
