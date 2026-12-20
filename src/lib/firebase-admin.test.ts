import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  AuthConfigError,
  AuthServiceUnavailableError,
  AuthTokenError,
  verifyFirebaseIdToken,
} from './firebase-admin.ts';

const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', {
  modulusLength: 2048,
});
const publicPem = publicKey.export({ type: 'spki', format: 'pem' }).toString();

const { privateKey: otherPrivateKey } = crypto.generateKeyPairSync('rsa', {
  modulusLength: 2048,
});

function b64url(obj: unknown): string {
  return Buffer.from(JSON.stringify(obj), 'utf8').toString('base64url');
}

function signJwt(
  payload: Record<string, unknown>,
  header: Record<string, unknown> = { alg: 'RS256', kid: 'key-1', typ: 'JWT' },
  key = privateKey,
): string {
  const h = b64url(header);
  const p = b64url(payload);
  const sig = crypto.sign('RSA-SHA256', Buffer.from(`${h}.${p}`, 'utf8'), key).toString('base64url');
  return `${h}.${p}.${sig}`;
}

const PROJECT_ID = 'crewlife-3b36a';
const NOW = 1_766_000_000;

function basePayload(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    iss: `https://securetoken.google.com/${PROJECT_ID}`,
    aud: PROJECT_ID,
    sub: 'uid_abc123',
    iat: NOW - 60,
    exp: NOW + 3600,
    auth_time: NOW - 60,
    email: 'pilot@example.com',
    email_verified: true,
    name: 'Test Pilot',
    ...overrides,
  };
}

const mockCerts = async () => ({ 'key-1': publicPem });

test('verifyFirebaseIdToken accepts a valid RS256 Firebase ID token', async () => {
  const token = signJwt(basePayload());
  const decoded = await verifyFirebaseIdToken(token, {
    projectId: PROJECT_ID,
    nowSeconds: NOW,
    getCerts: mockCerts,
  });
  assert.equal(decoded.uid, 'uid_abc123');
  assert.equal(decoded.email, 'pilot@example.com');
  assert.equal(decoded.email_verified, true);
  assert.equal(decoded.name, 'Test Pilot');
});

test('verifyFirebaseIdToken rejects wrong audience or issuer', async () => {
  const wrongAud = signJwt(basePayload({ aud: 'other-project' }));
  await assert.rejects(
    () => verifyFirebaseIdToken(wrongAud, { projectId: PROJECT_ID, nowSeconds: NOW, getCerts: mockCerts }),
    AuthTokenError,
  );

  const wrongIss = signJwt(basePayload({ iss: 'https://securetoken.google.com/other-project' }));
  await assert.rejects(
    () => verifyFirebaseIdToken(wrongIss, { projectId: PROJECT_ID, nowSeconds: NOW, getCerts: mockCerts }),
    AuthTokenError,
  );
});

test('verifyFirebaseIdToken rejects expired tokens and future iat/auth_time', async () => {
  const expired = signJwt(basePayload({ exp: NOW - 1 }));
  await assert.rejects(
    () => verifyFirebaseIdToken(expired, { projectId: PROJECT_ID, nowSeconds: NOW, getCerts: mockCerts }),
    AuthTokenError,
  );

  const futureIat = signJwt(basePayload({ iat: NOW + 600 }));
  await assert.rejects(
    () => verifyFirebaseIdToken(futureIat, { projectId: PROJECT_ID, nowSeconds: NOW, getCerts: mockCerts }),
    AuthTokenError,
  );

  const futureAuth = signJwt(basePayload({ auth_time: NOW + 600 }));
  await assert.rejects(
    () => verifyFirebaseIdToken(futureAuth, { projectId: PROJECT_ID, nowSeconds: NOW, getCerts: mockCerts }),
    AuthTokenError,
  );
});

test('verifyFirebaseIdToken rejects algorithm confusion and tampered signatures', async () => {
  const noneAlg = `${b64url({ alg: 'none', kid: 'key-1' })}.${b64url(basePayload())}.sig`;
  await assert.rejects(
    () => verifyFirebaseIdToken(noneAlg, { projectId: PROJECT_ID, nowSeconds: NOW, getCerts: mockCerts }),
    AuthTokenError,
  );

  const wrongSig = signJwt(basePayload(), { alg: 'RS256', kid: 'key-1' }, otherPrivateKey);
  await assert.rejects(
    () => verifyFirebaseIdToken(wrongSig, { projectId: PROJECT_ID, nowSeconds: NOW, getCerts: mockCerts }),
    AuthTokenError,
  );

  const valid = signJwt(basePayload());
  const parts = valid.split('.');
  const tampered = `${parts[0]}.${b64url(basePayload({ email_verified: false, uid: 'evil' }))}.${parts[2]}`;
  await assert.rejects(
    () => verifyFirebaseIdToken(tampered, { projectId: PROJECT_ID, nowSeconds: NOW, getCerts: mockCerts }),
    AuthTokenError,
  );
});

test('verifyFirebaseIdToken refreshes certs once on unknown kid and rejects if still missing', async () => {
  let calls = 0;
  const rotatingCerts = async (forceRefresh: boolean): Promise<Record<string, string>> => {
    calls += 1;
    return forceRefresh ? { 'key-2': publicPem } : { 'key-1': publicPem };
  };
  const rotatedToken = signJwt(basePayload(), { alg: 'RS256', kid: 'key-2' });
  const decoded = await verifyFirebaseIdToken(rotatedToken, {
    projectId: PROJECT_ID,
    nowSeconds: NOW,
    getCerts: rotatingCerts,
  });
  assert.equal(decoded.uid, 'uid_abc123');
  assert.equal(calls, 2);

  const unknownKid = signJwt(basePayload(), { alg: 'RS256', kid: 'missing-key' });
  await assert.rejects(
    () => verifyFirebaseIdToken(unknownKid, { projectId: PROJECT_ID, nowSeconds: NOW, getCerts: mockCerts }),
    AuthTokenError,
  );
});

test('verifyFirebaseIdToken throws AuthConfigError when projectId is missing and propagates cert outages', async () => {
  const token = signJwt(basePayload());
  await assert.rejects(
    () => verifyFirebaseIdToken(token, { projectId: '', nowSeconds: NOW, getCerts: mockCerts }),
    AuthConfigError,
  );
  await assert.rejects(
    () =>
      verifyFirebaseIdToken(token, {
        projectId: PROJECT_ID,
        nowSeconds: NOW,
        getCerts: async () => {
          throw new AuthServiceUnavailableError('Google certs down');
        },
      }),
    AuthServiceUnavailableError,
  );
});
