import type { IncomingMessage, ServerResponse } from 'node:http';

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'POST') {
    res.statusCode = 200;
    res.end(JSON.stringify({ receivedBytes: 0, serverTime: Date.now() }));
    return;
  }

  let receivedBytes = 0;
  const maybeParsed = (req as IncomingMessage & { body?: unknown }).body;

  if (Buffer.isBuffer(maybeParsed)) {
    receivedBytes = maybeParsed.length;
  } else if (typeof maybeParsed === 'string') {
    receivedBytes = Buffer.byteLength(maybeParsed);
  } else if (maybeParsed instanceof Uint8Array) {
    receivedBytes = maybeParsed.byteLength;
  } else {
    for await (const chunk of req) {
      if (Buffer.isBuffer(chunk)) {
        receivedBytes += chunk.length;
      } else if (typeof chunk === 'string') {
        receivedBytes += Buffer.byteLength(chunk);
      }
      if (receivedBytes > 5 * 1024 * 1024) break;
    }
  }

  res.statusCode = 200;
  res.end(
    JSON.stringify({
      receivedBytes,
      serverTime: Date.now(),
    })
  );
}
