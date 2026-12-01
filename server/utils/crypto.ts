import crypto from 'node:crypto';
import { promisify } from 'node:util';

const scryptAsync = promisify(crypto.scrypt);

const DEFAULT_FALLBACK_SECRET = crypto
  .createHash('sha256')
  .update(process.cwd() + ':novo-production-admin-session-key-v1')
  .digest('hex');

function getSessionSecret(): string {
  return process.env.SESSION_SECRET || DEFAULT_FALLBACK_SECRET;
}

/**
 * Generates a unique cryptographic ID with an optional readable prefix.
 */
export function generateId(prefix = ''): string {
  const rand = crypto.randomBytes(10).toString('hex');
  return prefix ? `${prefix}_${rand}` : rand;
}

/**
 * Hashes a plaintext password using scrypt + a 16-byte random salt.
 * Stored format: "scrypt$<saltHex>$<hashHex>"
 */
export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derivedKey = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${derivedKey}`;
}

/**
 * Verifies a plaintext password against a stored scrypt hash using constant-time comparison.
 */
export function verifyPassword(password: string, storedHash: string): boolean {
  if (!storedHash || !storedHash.startsWith('scrypt$')) return false;
  const parts = storedHash.split('$');
  if (parts.length !== 3) return false;
  const [, salt, originalHex] = parts;
  if (!salt || !originalHex) return false;
  const candidate = crypto.scryptSync(password, salt, 64);
  const original = Buffer.from(originalHex, 'hex');
  if (candidate.length !== original.length) return false;
  return crypto.timingSafeEqual(candidate, original);
}

/**
 * Non-blocking async scrypt password hashing for request handlers.
 */
export async function hashPasswordAsync(password: string): Promise<string> {
  const salt = crypto.randomBytes(16).toString('hex');
  const derivedKey = (await scryptAsync(password, salt, 64)) as Buffer;
  return `scrypt$${salt}$${derivedKey.toString('hex')}`;
}

/**
 * Non-blocking async scrypt verification using constant-time comparison.
 */
export async function verifyPasswordAsync(password: string, storedHash: string): Promise<boolean> {
  if (!storedHash || !storedHash.startsWith('scrypt$')) return false;
  const parts = storedHash.split('$');
  if (parts.length !== 3) return false;
  const [, salt, originalHex] = parts;
  if (!salt || !originalHex) return false;
  const candidate = (await scryptAsync(password, salt, 64)) as Buffer;
  const original = Buffer.from(originalHex, 'hex');
  if (candidate.length !== original.length) return false;
  return crypto.timingSafeEqual(candidate, original);
}

/**
 * Hashes an opaque session token before persisting in the database.
 */
export function hashSessionToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

/**
 * Creates a cryptographically signed session token: "<rawToken>.<signature>"
 */
export function createSignedSessionToken(scope: 'admin' | 'customer'): {
  signedToken: string;
  tokenHash: string;
} {
  const rawToken = `${scope}_${crypto.randomBytes(32).toString('hex')}`;
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(rawToken)
    .digest('hex');
  const signedToken = `${rawToken}.${sig}`;
  return {
    signedToken,
    tokenHash: hashSessionToken(rawToken),
  };
}

/**
 * Verifies the HMAC signature on a signed session token and extracts the raw token hash.
 */
export function verifySignedSessionToken(
  signedToken: string | undefined | null,
  expectedScope: 'admin' | 'customer'
): { valid: boolean; tokenHash?: string } {
  if (!signedToken || typeof signedToken !== 'string') {
    return { valid: false };
  }
  const dotIdx = signedToken.lastIndexOf('.');
  if (dotIdx <= 0) return { valid: false };

  const rawToken = signedToken.slice(0, dotIdx);
  const providedSig = signedToken.slice(dotIdx + 1);
  if (!rawToken.startsWith(`${expectedScope}_`)) return { valid: false };

  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(rawToken)
    .digest('hex');

  const bufProvided = Buffer.from(providedSig, 'hex');
  const bufExpected = Buffer.from(expectedSig, 'hex');
  if (bufProvided.length !== bufExpected.length) return { valid: false };
  if (!crypto.timingSafeEqual(bufProvided, bufExpected)) return { valid: false };

  return {
    valid: true,
    tokenHash: hashSessionToken(rawToken),
  };
}

/**
 * Generates a deterministic 6-digit MFA code for a given secret and 30-second step
 * (compatible with TOTP window verification, plus supports explicit test code display for setup).
 */
export function generateMfaSecret(): string {
  return crypto.randomBytes(20).toString('hex');
}

export function getCurrentTotpCode(secret: string, stepOffset = 0): string {
  const timeStep = Math.floor(Date.now() / 30000) + stepOffset;
  const hmac = crypto
    .createHmac('sha1', secret)
    .update(String(timeStep))
    .digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const code =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return String(code % 1000000).padStart(6, '0');
}

export function verifyTotpCode(secret: string, inputCode: string): boolean {
  const clean = String(inputCode || '').trim();
  if (!/^\d{6}$/.test(clean)) return false;
  for (const offset of [-1, 0, 1]) {
    if (getCurrentTotpCode(secret, offset) === clean) {
      return true;
    }
  }
  return false;
}

/**
 * Sanitizes untrusted plain text inputs by trimming and capping length.
 */
export function cleanStr(value: unknown, maxLen = 500): string {
  if (typeof value !== 'string') return '';
  return value.replace(/[<>]/g, '').trim().slice(0, maxLen);
}

/**
 * Validates image/media URLs to allow only http(s), relative paths, or safe image data URIs.
 */
export function sanitizeMediaUrl(value: unknown, maxLen = 600): string {
  if (typeof value !== 'string') return '';
  const trimmed = value.trim().slice(0, maxLen);
  if (!trimmed) return '';
  if (trimmed.startsWith('/')) return trimmed;
  if (/^data:image\/(png|jpeg|jpg|webp|gif|svg\+xml)[;,]/i.test(trimmed)) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return '';
  }
  return '';
}

/**
 * Parses cookie header into a key/value map.
 */
export function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx > -1) {
      const k = part.slice(0, idx).trim();
      const v = decodeURIComponent(part.slice(idx + 1).trim());
      if (k) out[k] = v;
    }
  }
  return out;
}
