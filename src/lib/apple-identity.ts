import { createHash, createPublicKey, verify } from 'node:crypto';

export interface AppleJwk {
  kty: string;
  kid: string;
  use?: string;
  alg?: string;
  n?: string;
  e?: string;
}

export interface AppleTokenPayload {
  iss?: string;
  aud?: string | string[];
  exp?: number;
  iat?: number;
  sub?: string;
  email?: string;
  email_verified?: boolean | string;
}

const APPLE_KEYS_URL = 'https://appleid.apple.com/auth/keys';
const DEFAULT_APPLE_AUDIENCE = 'com.kjlokeshkumar.sourashtrachef';

let cachedKeys: AppleJwk[] = [];
let cachedAt = 0;
const CACHE_TTL_MS = 60 * 60 * 1000;

export function appleUsernameFromSubject(subject: string): string {
  const identifier = createHash('sha256').update(subject).digest('hex').slice(0, 32);
  return `apple_${identifier}`;
}

function decodeBase64UrlJson<T>(segment: string): T {
  const padded = segment.replace(/-/g, '+').replace(/_/g, '/');
  const json = Buffer.from(padded, 'base64').toString('utf8');
  return JSON.parse(json) as T;
}

async function fetchAppleJwks(forceRefresh = false): Promise<AppleJwk[]> {
  if (!forceRefresh && cachedKeys.length > 0 && Date.now() - cachedAt < CACHE_TTL_MS) {
    return cachedKeys;
  }
  const res = await fetch(APPLE_KEYS_URL);
  if (!res.ok) {
    throw new Error(`Failed to fetch Apple public keys (${res.status}).`);
  }
  const data = (await res.json()) as { keys?: AppleJwk[] };
  if (!Array.isArray(data.keys) || data.keys.length === 0) {
    throw new Error('Apple public keys response was empty.');
  }
  cachedKeys = data.keys;
  cachedAt = Date.now();
  return cachedKeys;
}

export function verifyAppleJwtWithJwk(
  identityToken: string,
  jwk: AppleJwk,
  allowedAudiences: string[] = [DEFAULT_APPLE_AUDIENCE],
  nowMs = Date.now(),
): AppleTokenPayload {
  const parts = identityToken.split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed Apple identity token.');
  }
  const [headerB64, payloadB64, signatureB64] = parts;
  const header = decodeBase64UrlJson<{ alg?: string; kid?: string }>(headerB64);
  if (header.alg !== 'RS256' || !header.kid || header.kid !== jwk.kid) {
    throw new Error('Apple token header does not match key.');
  }

  const publicKey = createPublicKey({ key: jwk as unknown as JsonWebKey, format: 'jwk' });
  const sigBuffer = Buffer.from(signatureB64.replace(/-/g, '+').replace(/_/g, '/'), 'base64');
  const isValid = verify('RSA-SHA256', Buffer.from(`${headerB64}.${payloadB64}`), publicKey, sigBuffer);
  if (!isValid) {
    throw new Error('Invalid Apple identity token signature.');
  }

  const payload = decodeBase64UrlJson<AppleTokenPayload>(payloadB64);
  if (payload.iss !== 'https://appleid.apple.com') {
    throw new Error('Invalid Apple token issuer.');
  }
  const audiences = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
  if (!audiences.some((aud) => typeof aud === 'string' && allowedAudiences.includes(aud))) {
    throw new Error('Invalid Apple token audience.');
  }
  if (typeof payload.exp !== 'number' || payload.exp * 1000 <= nowMs) {
    throw new Error('Apple identity token has expired.');
  }
  if (!payload.sub || typeof payload.sub !== 'string') {
    throw new Error('Apple identity token missing subject.');
  }
  return payload;
}

export async function verifyAppleIdentityToken(
  identityToken: string,
  configuredAudiences?: string,
): Promise<AppleTokenPayload> {
  const parts = identityToken.split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed Apple identity token.');
  }
  const header = decodeBase64UrlJson<{ alg?: string; kid?: string }>(parts[0]);
  if (!header.kid) {
    throw new Error('Apple identity token missing key ID.');
  }

  let keys = await fetchAppleJwks(false);
  let matchingKey = keys.find((k) => k.kid === header.kid);
  if (!matchingKey) {
    keys = await fetchAppleJwks(true);
    matchingKey = keys.find((k) => k.kid === header.kid);
  }
  if (!matchingKey) {
    throw new Error('No matching Apple signing key found.');
  }

  const allowedAudiences = (configuredAudiences || DEFAULT_APPLE_AUDIENCE)
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  return verifyAppleJwtWithJwk(identityToken, matchingKey, allowedAudiences);
}
