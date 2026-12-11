import assert from 'node:assert/strict';
import { generateKeyPairSync, sign } from 'node:crypto';
import test from 'node:test';
import {
  appleUsernameFromSubject,
  verifyAppleJwtWithJwk,
} from '../src/lib/apple-identity.ts';

function toBase64Url(input) {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function createSignedJwt(payload, privateKey, kid = 'test-kid') {
  const header = toBase64Url(JSON.stringify({ alg: 'RS256', kid }));
  const body = toBase64Url(JSON.stringify(payload));
  const signature = sign('RSA-SHA256', Buffer.from(`${header}.${body}`), privateKey);
  return `${header}.${body}.${toBase64Url(signature)}`;
}

test('appleUsernameFromSubject is stable and does not expose raw subject', () => {
  const rawSub = '001234.abcdef1234567890.0123';
  const a = appleUsernameFromSubject(rawSub);
  const b = appleUsernameFromSubject(rawSub);
  assert.equal(a, b);
  assert.ok(a.startsWith('apple_'));
  assert.equal(a.includes(rawSub), false);
});

test('verifyAppleJwtWithJwk verifies valid RS256 Apple JWT and rejects invalid ones', () => {
  const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const jwk = publicKey.export({ format: 'jwk' });
  jwk.kid = 'test-kid';

  const nowSec = Math.floor(Date.now() / 1000);
  const validJwt = createSignedJwt(
    {
      iss: 'https://appleid.apple.com',
      aud: 'com.kjlokeshkumar.sourashtrachef',
      sub: '001234.apple.sub',
      email: 'user@privaterelay.appleid.com',
      exp: nowSec + 300,
    },
    privateKey,
  );

  const verified = verifyAppleJwtWithJwk(
    validJwt,
    jwk,
    ['com.kjlokeshkumar.sourashtrachef'],
    nowSec * 1000,
  );
  assert.equal(verified.sub, '001234.apple.sub');
  assert.equal(verified.email, 'user@privaterelay.appleid.com');

  const wrongAudJwt = createSignedJwt(
    {
      iss: 'https://appleid.apple.com',
      aud: 'com.other.app',
      sub: '001234.apple.sub',
      exp: nowSec + 300,
    },
    privateKey,
  );
  assert.throws(
    () => verifyAppleJwtWithJwk(wrongAudJwt, jwk, ['com.kjlokeshkumar.sourashtrachef'], nowSec * 1000),
    /audience/i,
  );

  const expiredJwt = createSignedJwt(
    {
      iss: 'https://appleid.apple.com',
      aud: 'com.kjlokeshkumar.sourashtrachef',
      sub: '001234.apple.sub',
      exp: nowSec - 10,
    },
    privateKey,
  );
  assert.throws(
    () => verifyAppleJwtWithJwk(expiredJwt, jwk, ['com.kjlokeshkumar.sourashtrachef'], nowSec * 1000),
    /expired/i,
  );
});
