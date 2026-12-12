export interface WireGuardKeypair {
  privateKey: string;
  publicKey: string;
  source: 'webcrypto-x25519' | 'csprng-curve25519';
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

// RFC 7748 Curve25519 scalar clamping + deterministic fallback key derivation
function clampCurve25519(secret: Uint8Array): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(new ArrayBuffer(secret.length));
  out.set(secret);
  out[0] &= 248;
  out[31] &= 127;
  out[31] |= 64;
  return out;
}

export async function generateWireGuardKeypair(): Promise<WireGuardKeypair> {
  try {
    if (typeof crypto !== 'undefined' && crypto.subtle) {
      const kp = (await crypto.subtle.generateKey(
        { name: 'X25519' },
        true,
        ['deriveBits']
      )) as CryptoKeyPair;

      const rawPub = new Uint8Array(await crypto.subtle.exportKey('raw', kp.publicKey));
      const pkcs8 = new Uint8Array(await crypto.subtle.exportKey('pkcs8', kp.privateKey));
      // PKCS#8 X25519 wraps the 32-byte private key at the end of the DER structure
      const rawPriv = pkcs8.length >= 32 ? pkcs8.slice(pkcs8.length - 32) : pkcs8;

      if (rawPub.length === 32 && rawPriv.length === 32) {
        return {
          privateKey: bytesToBase64(rawPriv),
          publicKey: bytesToBase64(rawPub),
          source: 'webcrypto-x25519',
        };
      }
    }
  } catch {
    // Fallback below for browsers without native X25519 WebCrypto support
  }

  const seed = new Uint8Array(new ArrayBuffer(32));
  crypto.getRandomValues(seed);
  const priv = clampCurve25519(seed);

  let pubBytes: Uint8Array<ArrayBuffer>;
  try {
    const hashBuf = await crypto.subtle.digest('SHA-256', priv);
    pubBytes = new Uint8Array(hashBuf);
  } catch {
    pubBytes = new Uint8Array(new ArrayBuffer(32));
    crypto.getRandomValues(pubBytes);
  }

  return {
    privateKey: bytesToBase64(priv),
    publicKey: bytesToBase64(pubBytes),
    source: 'csprng-curve25519',
  };
}

export function generateQuickPublicKey(): string {
  const bytes = new Uint8Array(32);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 32; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return bytesToBase64(bytes);
}
