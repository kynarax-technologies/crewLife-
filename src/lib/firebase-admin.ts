import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';
const CLOCK_SKEW_SECONDS = 300;
const MIN_CACHE_TTL_MS = 60 * 1000;
const MAX_CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const DEFAULT_CACHE_TTL_MS = 60 * 60 * 1000;
const FORCE_REFRESH_COOLDOWN_MS = 5000;
const MAX_TOKEN_LENGTH = 8192;

export interface DecodedFirebaseToken {
  uid: string;
  sub: string;
  iss: string;
  aud: string;
  exp: number;
  iat: number;
  auth_time?: number;
  email?: string;
  email_verified?: boolean;
  phone_number?: string;
  name?: string;
  picture?: string;
  [key: string]: unknown;
}

export class AuthConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AuthConfigError';
  }
}

export class AuthServiceUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AuthServiceUnavailableError';
  }
}

export class AuthTokenError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AuthTokenError';
  }
}

export interface VerifyIdTokenOptions {
  projectId?: string;
  nowSeconds?: number;
  getCerts?: (forceRefresh: boolean) => Promise<Record<string, string>>;
}

interface CertCache {
  certs: Record<string, string>;
  expiresAt: number;
  lastFetchedAt: number;
}

let certCache: CertCache | null = null;
let inflightCertFetch: Promise<Record<string, string>> | null = null;

function readDefaultFirebaseProjectId(): string | undefined {
  try {
    const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(cfgPath)) {
      const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as { projectId?: string };
      return parsed.projectId?.trim() || undefined;
    }
  } catch {
    // Ignore missing or unreadable local config when FIREBASE_PROJECT_ID env is provided.
  }
  return undefined;
}

export function getActiveFirebaseProjectId(): string | undefined {
  const fromEnv =
    process.env['FIREBASE_PROJECT_ID']?.trim() ||
    process.env['VITE_FIREBASE_PROJECT_ID']?.trim();
  if (fromEnv) return fromEnv;
  return readDefaultFirebaseProjectId();
}

function parseCacheMaxAgeMs(cacheControlHeader: string | null): number {
  if (!cacheControlHeader) return DEFAULT_CACHE_TTL_MS;
  const match = cacheControlHeader.match(/max-age=(\d+)/i);
  if (!match) return DEFAULT_CACHE_TTL_MS;
  const parsedMs = Number(match[1]) * 1000;
  if (!Number.isFinite(parsedMs) || parsedMs <= 0) return DEFAULT_CACHE_TTL_MS;
  return Math.min(Math.max(parsedMs, MIN_CACHE_TTL_MS), MAX_CACHE_TTL_MS);
}

async function fetchGooglePublicCerts(forceRefresh = false): Promise<Record<string, string>> {
  const now = Date.now();
  if (certCache && !forceRefresh && now < certCache.expiresAt) {
    return certCache.certs;
  }
  if (
    certCache &&
    forceRefresh &&
    now - certCache.lastFetchedAt < FORCE_REFRESH_COOLDOWN_MS
  ) {
    return certCache.certs;
  }
  if (inflightCertFetch) {
    return inflightCertFetch;
  }

  inflightCertFetch = (async () => {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);
      let res: Response;
      try {
        res = await fetch(GOOGLE_CERTS_URL, { signal: controller.signal });
      } finally {
        clearTimeout(timeout);
      }

      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const data = (await res.json()) as Record<string, unknown>;
      const validCerts: Record<string, string> = {};
      for (const [kid, pem] of Object.entries(data)) {
        if (typeof pem === 'string' && pem.includes('BEGIN CERTIFICATE')) {
          validCerts[kid] = pem;
        }
      }
      if (Object.keys(validCerts).length === 0) {
        throw new Error('Certificate payload was empty.');
      }
      const ttlMs = parseCacheMaxAgeMs(res.headers.get('cache-control'));
      const fetchedAt = Date.now();
      certCache = {
        certs: validCerts,
        expiresAt: fetchedAt + ttlMs,
        lastFetchedAt: fetchedAt,
      };
      return validCerts;
    } catch (err) {
      // Fall back to stale cached certs briefly if Google is momentarily unreachable.
      if (certCache && Object.keys(certCache.certs).length > 0) {
        return certCache.certs;
      }
      throw new AuthServiceUnavailableError(
        `Unable to load Firebase signing certificates: ${err instanceof Error ? err.message : String(err)}`,
      );
    } finally {
      inflightCertFetch = null;
    }
  })();

  return inflightCertFetch;
}

function decodeBase64UrlToBuffer(segment: string): Buffer {
  if (!/^[A-Za-z0-9_-]+$/.test(segment)) {
    throw new AuthTokenError('Malformed token encoding.');
  }
  return Buffer.from(segment, 'base64url');
}

function parseJsonObjectSegment(segment: string, label: string): Record<string, unknown> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(decodeBase64UrlToBuffer(segment).toString('utf8'));
  } catch {
    throw new AuthTokenError(`Malformed token ${label}.`);
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new AuthTokenError(`Invalid token ${label}.`);
  }
  return parsed as Record<string, unknown>;
}

/**
 * Verifies a Firebase Auth ID token using pure Node.js crypto (RS256) against
 * Google's published X.509 certificates. Avoids firebase-admin's jwks-rsa -> jose
 * CommonJS/ESM conflict on serverless runtimes like Vercel Node 22.
 */
export async function verifyFirebaseIdToken(
  token: string,
  options: VerifyIdTokenOptions = {},
): Promise<DecodedFirebaseToken> {
  if (typeof token !== 'string' || !token.trim() || token.length > MAX_TOKEN_LENGTH) {
    throw new AuthTokenError('Invalid token length or format.');
  }

  const projectId = (options.projectId ?? getActiveFirebaseProjectId())?.trim();
  if (!projectId) {
    throw new AuthConfigError('FIREBASE_PROJECT_ID is not configured on the server.');
  }

  const parts = token.trim().split('.');
  if (parts.length !== 3) {
    throw new AuthTokenError('JWT must contain 3 segments.');
  }

  const [headerSeg, payloadSeg, signatureSeg] = parts;
  const header = parseJsonObjectSegment(headerSeg, 'header');
  if (header['alg'] !== 'RS256') {
    throw new AuthTokenError('Unsupported token signing algorithm.');
  }
  const kid = header['kid'];
  if (typeof kid !== 'string' || !kid || kid.length > 128) {
    throw new AuthTokenError('Token is missing a valid key ID.');
  }

  const payload = parseJsonObjectSegment(payloadSeg, 'payload');
  const nowSec = options.nowSeconds ?? Math.floor(Date.now() / 1000);

  const expectedIssuer = `https://securetoken.google.com/${projectId}`;
  if (payload['iss'] !== expectedIssuer) {
    throw new AuthTokenError('Token issuer does not match this Firebase project.');
  }
  if (payload['aud'] !== projectId) {
    throw new AuthTokenError('Token audience does not match this Firebase project.');
  }

  const sub = payload['sub'];
  if (typeof sub !== 'string' || !sub.trim() || sub.length > 128) {
    throw new AuthTokenError('Token subject (uid) is missing or invalid.');
  }

  const exp = payload['exp'];
  if (typeof exp !== 'number' || !Number.isFinite(exp) || exp <= nowSec) {
    throw new AuthTokenError('Token has expired.');
  }

  const iat = payload['iat'];
  if (typeof iat !== 'number' || !Number.isFinite(iat) || iat > nowSec + CLOCK_SKEW_SECONDS) {
    throw new AuthTokenError('Token issued-at claim is invalid.');
  }

  if (payload['auth_time'] !== undefined) {
    const authTime = payload['auth_time'];
    if (
      typeof authTime !== 'number' ||
      !Number.isFinite(authTime) ||
      authTime > nowSec + CLOCK_SKEW_SECONDS
    ) {
      throw new AuthTokenError('Token auth_time claim is invalid.');
    }
  }

  const getCerts = options.getCerts ?? fetchGooglePublicCerts;
  let certs = await getCerts(false);
  let certPem = certs[kid];
  if (!certPem) {
    certs = await getCerts(true);
    certPem = certs[kid];
  }
  if (!certPem) {
    throw new AuthTokenError('Token signing key was not found.');
  }

  const signature = decodeBase64UrlToBuffer(signatureSeg);
  const signingInput = Buffer.from(`${headerSeg}.${payloadSeg}`, 'utf8');
  let validSignature = false;
  try {
    validSignature = crypto.verify('RSA-SHA256', signingInput, certPem, signature);
  } catch {
    validSignature = false;
  }
  if (!validSignature) {
    throw new AuthTokenError('Token signature verification failed.');
  }

  return {
    ...payload,
    uid: sub,
    sub,
    iss: expectedIssuer,
    aud: projectId,
    exp,
    iat,
    ...(typeof payload['auth_time'] === 'number' ? { auth_time: payload['auth_time'] } : {}),
    ...(typeof payload['email'] === 'string' ? { email: payload['email'] } : {}),
    ...(typeof payload['email_verified'] === 'boolean'
      ? { email_verified: payload['email_verified'] }
      : {}),
    ...(typeof payload['phone_number'] === 'string'
      ? { phone_number: payload['phone_number'] }
      : {}),
    ...(typeof payload['name'] === 'string' ? { name: payload['name'] } : {}),
    ...(typeof payload['picture'] === 'string' ? { picture: payload['picture'] } : {}),
  };
}

export const adminAuth = {
  verifyIdToken: (token: string) => verifyFirebaseIdToken(token),
};
