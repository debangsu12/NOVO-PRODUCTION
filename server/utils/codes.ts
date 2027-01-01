/**
 * Centralized formatters for the four distinct Novo identifiers:
 * 1. Customer Code:     INT-PA-000000001 (permanent, registered customers only)
 * 2. Subscription Code: 001-SUBSC-NV     (global sequential, grows past 999)
 * 3. Token Number:      001              (global sequential, separate counter, grows past 999)
 * 4. Invoice Number:    NV-ORD-000001-PA-000000001 (guests use 000000000, grows past 999999)
 */

export const CUSTOMER_CODE_PREFIX = 'INT-PA-';
export const GUEST_CUSTOMER_DIGITS = '000000000';

export function formatCustomerCode(seq: number): string {
  const n = Math.max(1, Math.floor(Number(seq) || 1));
  return `${CUSTOMER_CODE_PREFIX}${String(n).padStart(9, '0')}`;
}

export function extractCustomerDigits(intlCustomerCode?: string | null): string {
  const raw = String(intlCustomerCode || '').trim().toUpperCase();
  const match = raw.match(/^INT-PA-(\d+)$/);
  if (match && match[1]) {
    return match[1].padStart(9, '0');
  }
  return GUEST_CUSTOMER_DIGITS;
}

export function formatSubscriptionCode(seq: number): string {
  const n = Math.max(1, Math.floor(Number(seq) || 1));
  return `${String(n).padStart(3, '0')}-SUBSC-NV`;
}

export function formatTokenNumber(seq: number): string {
  const n = Math.max(1, Math.floor(Number(seq) || 1));
  return String(n).padStart(3, '0');
}

export function formatStoreInvoiceNumber(seq: number, intlCustomerCode?: string | null): string {
  const n = Math.max(1, Math.floor(Number(seq) || 1));
  const custDigits = extractCustomerDigits(intlCustomerCode);
  return `NV-ORD-${String(n).padStart(6, '0')}-PA-${custDigits}`;
}

/**
 * Computes read-time subscription display status:
 * If stored status is 'active' and ends_at has passed, returns 'expired'.
 */
export function computeSubscriptionDisplayStatus(
  status: string,
  endsAt?: string | null,
  nowMs: number = Date.now()
): 'pending' | 'active' | 'expired' | 'cancelled' {
  const normalized = String(status || 'pending').toLowerCase();
  if (normalized === 'active' && endsAt) {
    const endMs = Date.parse(String(endsAt));
    if (Number.isFinite(endMs) && endMs < nowMs) {
      return 'expired';
    }
  }
  if (normalized === 'active' || normalized === 'cancelled' || normalized === 'expired') {
    return normalized;
  }
  return 'pending';
}

/**
 * Neutralizes CSV formula injection (=, +, -, @, tab, CR) and quotes safely.
 */
export function csvEscapeCell(value: unknown): string {
  let str = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
}
