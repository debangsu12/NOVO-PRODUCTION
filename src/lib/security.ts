/**
 * Defensive Security, Input Sanitization & Privacy Suite
 * 
 * Complies with OWASP Top 10, ASVS and Secure Coding Standards:
 * 1. Environment & Secrets protection
 * 2. Strict PII Data Masking (Emails, Phone numbers, Names, Credentials)
 * 3. Error Masking (Zero stack trace / schema leakage to client UI)
 * 4. Input Sanitization & HTML entity encoding (XSS mitigation)
 * 5. Structural parameter boundary enforcement
 */

/**
 * Encodes special HTML characters into safe entities to prevent XSS injection.
 */
export function escapeHtml(str: string | null | undefined): string {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Sanitizes generic user text inputs: strips tags, scripts, dangerous URI schemes,
 * and caps string length to the defined bound.
 */
export function sanitizeText(
  input: string | null | undefined, 
  maxLength = 1000, 
  allowLineBreaks = true
): string {
  if (!input) return '';
  let cleaned = String(input)
    .replace(/\0/g, '') // Strip null bytes
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/<[^>]+>/g, '') // Strip HTML markup
    .replace(/javascript:/gi, '')
    .replace(/data:/gi, '')
    .replace(/vbscript:/gi, '')
    .replace(/on\w+\s*=/gi, '')
    .trim();

  if (!allowLineBreaks) {
    cleaned = cleaned.replace(/[\r\n\t]+/g, ' ');
  }

  return cleaned.slice(0, maxLength);
}

/**
 * Validates email format according to RFC 5322 bounded standard.
 */
export function validateEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  const trimmed = email.trim();
  if (trimmed.length < 5 || trimmed.length > 100) return false;
  const emailRegex = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/;
  return emailRegex.test(trimmed);
}

/**
 * Validates phone numbers: allowed characters include +, digits, spaces, -, ()
 */
export function validatePhone(phone: string | null | undefined): boolean {
  if (!phone) return false;
  const trimmed = phone.trim();
  if (trimmed.length < 7 || trimmed.length > 25) return false;
  const phoneRegex = /^\+?[0-9\s\-()]{7,25}$/;
  return phoneRegex.test(trimmed);
}

/**
 * Clamps numeric values within strict structural bounds.
 */
export function clampNumber(value: unknown, min: number, max: number, defaultValue: number): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (Number.isNaN(num) || !Number.isFinite(num)) {
    return defaultValue;
  }
  return Math.min(Math.max(num, min), max);
}

/**
 * Masks an email address for logging or display (e.g. j***e@e***e.com)
 */
export function maskEmail(email: string | null | undefined): string {
  if (!email) return '***@***.***';
  const parts = email.split('@');
  if (parts.length !== 2) return '***@***.***';
  const [local, domain] = parts;
  const maskedLocal = local.length <= 2 
    ? `${local[0] || '*'}***` 
    : `${local[0]}***${local[local.length - 1]}`;
  const domainParts = domain.split('.');
  if (domainParts.length >= 2) {
    const dName = domainParts[0];
    const tld = domainParts.slice(1).join('.');
    const maskedDomain = dName.length <= 2 
      ? `${dName[0] || '*'}***` 
      : `${dName[0]}***${dName[dName.length - 1]}`;
    return `${maskedLocal}@${maskedDomain}.${tld}`;
  }
  return `${maskedLocal}@${domain}`;
}

/**
 * Masks a phone number (e.g. ****-****-9644)
 */
export function maskPhone(phone: string | null | undefined): string {
  if (!phone) return '***-***-****';
  const digitsOnly = phone.replace(/\D/g, '');
  if (digitsOnly.length < 4) return '***-****';
  const visible = digitsOnly.slice(-4);
  return `****-****-${visible}`;
}

/**
 * Masks a client name (e.g. D*** C***)
 */
export function maskName(name: string | null | undefined): string {
  if (!name) return '***';
  const words = name.trim().split(/\s+/);
  return words.map(w => w.length > 1 ? `${w[0]}***` : w).join(' ');
}

/**
 * Deeply scrubs or redacts sensitive PII fields in diagnostic objects before logging.
 */
export function maskSensitiveObject<T>(data: T): unknown {
  if (!data || typeof data !== 'object') return data;
  if (Array.isArray(data)) {
    return data.map(maskSensitiveObject);
  }
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(data)) {
    const lowerKey = key.toLowerCase();
    if (lowerKey === 'email' || lowerKey.endsWith('email')) {
      result[key] = typeof value === 'string' ? maskEmail(value) : '[REDACTED_EMAIL]';
    } else if (lowerKey.includes('phone') || lowerKey.includes('mobile')) {
      result[key] = typeof value === 'string' ? maskPhone(value) : '[REDACTED_PHONE]';
    } else if (
      lowerKey.includes('password') || 
      lowerKey.includes('token') || 
      lowerKey.includes('secret') || 
      lowerKey.includes('auth') ||
      lowerKey === 'apikey'
    ) {
      result[key] = '[REDACTED_SECRET]';
    } else if (lowerKey.includes('address') || lowerKey.includes('street')) {
      result[key] = '[REDACTED_ADDRESS]';
    } else if (lowerKey === 'fullname' || lowerKey === 'clientname') {
      result[key] = typeof value === 'string' ? maskName(value) : '[REDACTED_NAME]';
    } else if (typeof value === 'object' && value !== null) {
      result[key] = maskSensitiveObject(value);
    } else {
      result[key] = value;
    }
  }
  return result;
}

/**
 * Sanitizes errors for safe UI presentation:
 * Suppresses database collection paths, internal identifiers, and call stacks.
 */
export function sanitizeUserFacingErrorMessage(error: unknown, fallbackMessage = 'An error occurred while processing your request. Please try again.'): string {
  if (!error) return fallbackMessage;
  const msg = error instanceof Error ? error.message : String(error);
  
  if (msg.includes('permission-denied') || msg.includes('PERMISSION_DENIED') || msg.includes('Missing or insufficient permissions')) {
    return 'Access denied. You do not have permission to perform this operation.';
  }
  if (msg.includes('unauthenticated') || msg.includes('UNAUTHENTICATED')) {
    return 'Authentication required. Please sign in with your Google account.';
  }
  if (msg.includes('network') || msg.includes('unavailable') || msg.includes('offline') || msg.includes('Failed to fetch')) {
    return 'Network connection unavailable. Please check your connection and retry.';
  }
  if (msg.includes('not-found') || msg.includes('NOT_FOUND')) {
    return 'The requested record could not be found.';
  }
  if (msg.includes('quota') || msg.includes('RESOURCE_EXHAUSTED')) {
    return 'Service request limit reached. Please wait a moment and try again.';
  }

  return fallbackMessage;
}
