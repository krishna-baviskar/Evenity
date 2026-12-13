import { expect, test } from 'vitest';

import {
  assertTrustedAuthOrigin,
  createGoogleIdTokenVerifier,
  readGoogleAuthConfig,
  validateVerifiedGoogleClaims,
} from '../src/auth/google.ts';
import {
  InvalidGoogleCredential,
  InvalidGoogleOrigin,
} from '../src/auth/errors.ts';

const CLIENT_ID = '123456789012-abc.apps.googleusercontent.com';
const clock = () => new Date('2026-12-13T12:00:00.000Z');
const futureExp = Math.floor(clock().getTime() / 1000) + 600;

function validPayload() {
  return {
    iss: 'https://accounts.google.com',
    aud: CLIENT_ID,
    sub: 'google-sub-1001',
    email: 'Asha.Shah@Example.com',
    email_verified: true,
    name: 'Asha Shah',
    picture: 'https://lh3.googleusercontent.com/a/avatar-1',
    nonce: 'nonce-1234567890abcdef',
    exp: futureExp,
    iat: futureExp - 600,
  };
}

test('readGoogleAuthConfig returns null when unconfigured and trims configured client IDs', () => {
  expect(readGoogleAuthConfig({})).toBeNull();
  expect(readGoogleAuthConfig({ GOOGLE_CLIENT_ID: '   ' })).toBeNull();
  expect(
    readGoogleAuthConfig({ GOOGLE_CLIENT_ID: `  ${CLIENT_ID}  ` }),
  ).toEqual({ clientId: CLIENT_ID });
});

test('createGoogleIdTokenVerifier rejects malformed or invalidly signed tokens via OAuth2Client', async () => {
  const verify = createGoogleIdTokenVerifier(CLIENT_ID, clock);
  await expect(verify('not-a-valid-google-jwt')).rejects.toBeInstanceOf(
    InvalidGoogleCredential,
  );
});

test('validateVerifiedGoogleClaims accepts valid claims and normalizes email safely', () => {
  const claims = validateVerifiedGoogleClaims(
    validPayload(),
    CLIENT_ID,
    clock(),
  );
  expect(claims).toEqual({
    sub: 'google-sub-1001',
    email: 'asha.shah@example.com',
    name: 'Asha Shah',
    avatarUrl: 'https://lh3.googleusercontent.com/a/avatar-1',
    nonce: 'nonce-1234567890abcdef',
  });

  // Drops non-HTTPS avatar URLs safely
  const nonHttpsAvatar = validateVerifiedGoogleClaims(
    { ...validPayload(), picture: 'http://insecure.example/a.png' },
    CLIENT_ID,
    clock(),
  );
  expect(nonHttpsAvatar.avatarUrl).toBeNull();
});

test.each([
  ['wrong issuer', { iss: 'https://evil.example.test' }],
  ['wrong audience', { aud: 'other-client.apps.googleusercontent.com' }],
  ['expired token', { exp: Math.floor(clock().getTime() / 1000) - 5 }],
  ['unverified email', { email_verified: false }],
  ['missing email', { email: undefined }],
  ['missing subject', { sub: '' }],
  ['missing nonce', { nonce: undefined }],
])('validateVerifiedGoogleClaims rejects %s', (_label, patch) => {
  expect(() =>
    validateVerifiedGoogleClaims(
      { ...validPayload(), ...patch },
      CLIENT_ID,
      clock(),
    ),
  ).toThrow(InvalidGoogleCredential);
});

test('assertTrustedAuthOrigin blocks cross-site requests and untrusted origins', () => {
  expect(() =>
    assertTrustedAuthOrigin(
      {
        origin: 'https://evil.example',
        host: 'eveniity.vercel.app',
        secFetchSite: 'same-origin',
      },
      undefined,
    ),
  ).toThrow(InvalidGoogleOrigin);

  expect(() =>
    assertTrustedAuthOrigin(
      {
        origin: 'https://eveniity.vercel.app',
        host: 'eveniity.vercel.app',
        secFetchSite: 'cross-site',
      },
      undefined,
    ),
  ).toThrow(InvalidGoogleOrigin);

  expect(() =>
    assertTrustedAuthOrigin(
      {
        origin: 'https://eveniity.vercel.app',
        host: 'eveniity.vercel.app',
        secFetchSite: 'same-origin',
      },
      'https://other.vercel.app',
    ),
  ).toThrow(InvalidGoogleOrigin);

  expect(() =>
    assertTrustedAuthOrigin(
      {
        origin: 'http://127.0.0.1:5173',
        host: '127.0.0.1:3000',
        secFetchSite: 'same-site',
      },
      undefined,
    ),
  ).not.toThrow();

  expect(() =>
    assertTrustedAuthOrigin(
      {
        origin: 'https://eveniity.vercel.app',
        host: 'eveniity.vercel.app',
        secFetchSite: 'same-origin',
      },
      'https://eveniity.vercel.app',
    ),
  ).not.toThrow();
});
