import crypto from 'node:crypto';

interface SessionRecord {
  token: string;
  createdAt: number;
  expiresAt: number;
}

export const SESSION_COOKIE_NAME = 'xp_cms_session';
export const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 ngày
export const SESSION_MAX_AGE_SECONDS = Math.floor(SESSION_TTL_MS / 1000);
const activeSessions = new Map<string, SessionRecord>();

/**
 * Generates a salted scrypt password hash string: "scrypt$<salt>$<hash>"
 */
export function hashPassword(plain: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(plain, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

/**
 * Verifies a plaintext password against a stored scrypt hash using timingSafeEqual.
 */
export function verifyPasswordHash(plain: string, storedHash: string): boolean {
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  try {
    const derived = crypto.scryptSync(plain, salt, 64);
    const expected = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

/**
 * Verifies a plaintext password against an environment secret without leaking timing.
 */
export function verifyEnvPassword(plain: string, envSecret: string): boolean {
  const a = crypto.createHash('sha256').update(plain).digest();
  const b = crypto.createHash('sha256').update(envSecret).digest();
  return crypto.timingSafeEqual(a, b);
}

export function createSessionToken(): { token: string; expiresAt: string } {
  cleanupExpiredSessions();
  const token = crypto.randomBytes(32).toString('hex');
  const now = Date.now();
  const expiresAt = now + SESSION_TTL_MS;
  activeSessions.set(token, { token, createdAt: now, expiresAt });
  return { token, expiresAt: new Date(expiresAt).toISOString() };
}

export function validateSessionToken(token: string | undefined): boolean {
  if (!token || token.length < 32) return false;
  cleanupExpiredSessions();
  const record = activeSessions.get(token);
  if (!record) return false;
  if (Date.now() > record.expiresAt) {
    activeSessions.delete(token);
    return false;
  }
  return true;
}

export function revokeSessionToken(token: string | undefined): void {
  if (token) {
    activeSessions.delete(token);
  }
}

export function cleanupExpiredSessions(): void {
  const now = Date.now();
  for (const [token, record] of activeSessions.entries()) {
    if (now > record.expiresAt) {
      activeSessions.delete(token);
    }
  }
}

export function getEnvAdminPassword(): string | null {
  const raw = process.env.ADMIN_PASSWORD?.trim();
  return raw && raw.length > 0 ? raw : null;
}

export function extractBearerToken(authHeader: string | undefined): string | undefined {
  if (!authHeader) return undefined;
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  return match?.[1]?.trim();
}

export function extractSessionCookie(cookieHeader: string | undefined): string | undefined {
  if (!cookieHeader) return undefined;
  const pairs = cookieHeader.split(';');
  for (const part of pairs) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const name = part.slice(0, idx).trim();
    if (name !== SESSION_COOKIE_NAME) continue;
    const value = part.slice(idx + 1).trim();
    if (/^[a-f0-9]{64}$/i.test(value)) {
      return value;
    }
    return undefined;
  }
  return undefined;
}
